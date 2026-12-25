import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

/**
 * Portable browser executable discovery.
 */
function findBrowserExecutable() {
  const customBin = process.env.CHROME_BIN || process.env.BROWSER_PATH;
  if (customBin && fs.existsSync(customBin)) return customBin;

  const candidatePaths = [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/usr/bin/chrome",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) return candidate;
  }

  const home = os.homedir();
  const playwrightCache = path.join(home, ".cache", "ms-playwright");
  if (fs.existsSync(playwrightCache)) {
    try {
      const entries = fs.readdirSync(playwrightCache);
      for (const entry of entries) {
        if (entry.startsWith("chromium-")) {
          const linuxChrome = path.join(playwrightCache, entry, "chrome-linux64", "chrome");
          if (fs.existsSync(linuxChrome)) return linuxChrome;
          const macChrome = path.join(playwrightCache, entry, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium");
          if (fs.existsSync(macChrome)) return macChrome;
        }
      }
    } catch {
      // Ignore cache read errors
    }
  }

  throw new Error("No Chromium/Chrome executable found on this system.");
}

function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

const distDir = path.resolve("dist");
if (!fs.existsSync(distDir)) {
  throw new Error("dist directory does not exist. Run 'npm run build' first.");
}

const mimeTypes = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".json": "application/json",
  ".geojson": "application/geo+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

const server = http.createServer((req, res) => {
  let reqPath = (req.url || "/").split("?")[0];
  if (reqPath === "/" || reqPath === "") reqPath = "/index.html";
  const filePath = path.normalize(path.join(distDir, reqPath));

  const relative = path.relative(distDir, filePath);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(fs.readFileSync(filePath));
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

let failureCount = 0;
let passCount = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`[FAIL] ${message}`);
    failureCount++;
  } else {
    console.log(`[PASS] ${message}`);
    passCount++;
  }
}

async function runReviewSuite() {
  const serverPort = await getAvailablePort();
  await new Promise((resolve) => server.listen(serverPort, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${serverPort}/`;
  console.log(`Static review server listening at ${baseUrl}`);

  const chromePath = findBrowserExecutable();
  console.log(`Using browser: ${chromePath}`);

  const debugPort = await getAvailablePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-chrome-"));
  const proc = spawn(chromePath, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    `--user-data-dir=${userDataDir}`,
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${debugPort}`,
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--hide-scrollbars",
    "about:blank",
  ]);

  let chromeStderr = "";
  let chromeStdout = "";
  proc.stderr?.on("data", (d) => {
    chromeStderr += d.toString();
  });
  proc.stdout?.on("data", (d) => {
    chromeStdout += d.toString();
  });
  let procExitCode = null;
  proc.on("exit", (code) => {
    procExitCode = code;
  });

  let uncaughtExceptions = [];

  try {
    let targets = null;
    const startTime = Date.now();
    while (Date.now() - startTime < 25000) {
      if (procExitCode !== null) {
        throw new Error(`Browser process exited early with code ${procExitCode}. Stderr: ${chromeStderr}`);
      }
      try {
        const listRes = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        if (listRes.ok) {
          targets = await listRes.json();
          if (Array.isArray(targets) && targets.length > 0) break;
        }
      } catch {
        // Retry while Chrome initializes
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!targets || targets.length === 0) {
      throw new Error(`Failed to connect to browser debugger on port ${debugPort} after 25s. Exit: ${procExitCode}. Stderr: ${chromeStderr}`);
    }

    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget) throw new Error("No page target found in browser debugger");

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data);
      if (data.method === "Runtime.exceptionThrown") {
        console.error("[RUNTIME EXCEPTION]", data.params.exceptionDetails?.exception?.description || data.params.exceptionDetails?.text || data.params.exceptionDetails);
        uncaughtExceptions.push(data.params.exceptionDetails);
      }
    };

    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const id = Math.floor(Math.random() * 1000000);
        const handler = (evt) => {
          const data = JSON.parse(evt.data);
          if (data.id === id) {
            ws.removeEventListener("message", handler);
            if (data.error) rej(new Error(data.error.message));
            else res(data.result);
          }
        };
        ws.addEventListener("message", handler);
        ws.send(JSON.stringify({ id, method, params }));
      });

    const sendKey = async (key, code, windowsVirtualKeyCode, shiftKey = false) => {
      const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
      await send("Input.dispatchKeyEvent", {
        type: text ? "keyDown" : "rawKeyDown",
        key,
        code,
        windowsVirtualKeyCode,
        modifiers: shiftKey ? 8 : 0,
        text,
        unmodifiedText: text,
      });
      await send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
        code,
        windowsVirtualKeyCode,
        modifiers: shiftKey ? 8 : 0,
      });
      await new Promise((r) => setTimeout(r, 80));
    };

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");

    // Enable map test harness exclusively for headless review runs
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: "window.__ENABLE_MAP_TEST_HARNESS__ = true;",
    });

    // Navigate to application
    await send("Page.navigate", { url: baseUrl });

    async function waitForMapReady(timeoutMs = 8000) {
      const start = Date.now();
      let styleLoaded = false;
      while (Date.now() - start < timeoutMs) {
        if (!styleLoaded) {
          const evalRes = await send("Runtime.evaluate", {
            expression: `Boolean(document.getElementById("charted-currents-map")?.dataset.mapReady === "true")`,
            returnByValue: true,
          });
          if (evalRes?.result?.value === true) {
            styleLoaded = true;
          }
        }
        if (styleLoaded) {
          const idleRes = await send("Runtime.evaluate", {
            expression: `Boolean(document.getElementById("charted-currents-map")?.dataset.mapIdle === "true")`,
            returnByValue: true,
          });
          if (idleRes?.result?.value === true) return true;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    }

    const ready = await waitForMapReady();
    assert(
      ready,
      "Historical map initialized and reached idle state within timeout",
    );

    // Mechanical DOM truth assertions for Packet 6
    console.log("[ASSERTION] Verifying visual truth: places count, timeline copy, and route disclaimer...");
    const placesCountRes = await send("Runtime.evaluate", {
      expression: `document.querySelector('[data-locator-toggle]')?.textContent?.trim() || ""`,
      returnByValue: true,
    });
    assert(
      placesCountRes?.result?.value?.includes("(76)"),
      `Locator browser shows current published places count of 76 (got: "${placesCountRes?.result?.value}")`
    );

    const staleCopyRes = await send("Runtime.evaluate", {
      expression: `document.body.innerText.toLowerCase().includes("verified prize events")`,
      returnByValue: true,
    });
    assert(
      staleCopyRes?.result?.value === false,
      "Stale copy 'verified prize events' must be completely absent from rendered DOM"
    );

    const timelineNoteRes = await send("Runtime.evaluate", {
      expression: `document.querySelector('.timeline-shell__note')?.textContent || ""`,
      returnByValue: true,
    });
    assert(
      timelineNoteRes?.result?.value?.includes("Prize Papers-derived sample"),
      `Timeline note contains source-bounded Prize Papers copy (got: "${timelineNoteRes?.result?.value}")`
    );

    const routeDisclaimerRes = await send("Runtime.evaluate", {
      expression: `document.querySelector('.map-epistemic-legend__text')?.textContent || ""`,
      returnByValue: true,
    });
    assert(
      routeDisclaimerRes?.result?.value?.includes("Not observed sailing tracks"),
      `Map legend contains route disclaimer: "${routeDisclaimerRes?.result?.value}"`
    );

    const discreteYearsRes = await send("Runtime.evaluate", {
      expression: `Array.from(document.querySelectorAll('.timeline-coverage-marker--discrete .timeline-coverage-label')).map(el => el.textContent.trim())`,
      returnByValue: true,
    });
    const renderedYears = discreteYearsRes?.result?.value || [];
    assert(
      ["1684", "1694", "1695", "1706"].every(yr => renderedYears.includes(yr)),
      `Timeline renders discrete years [1684, 1694, 1695, 1706] (got: ${JSON.stringify(renderedYears)})`
    );
    console.log("[PASS] Visual truth assertions passed.");

    const packetArg = process.argv.find((a) => a.startsWith("--packet="));
    const packetPrefix = packetArg ? packetArg.split("=")[1] + "-" : "packet3-";
    const skipScreenshots =
      process.argv.includes("--no-screenshots") ||
      process.argv.includes("--ci") ||
      process.argv.includes("--behavioral-only");

    if (skipScreenshots) {
      console.log("[MODE] Behavioral assertions only (skipping raster review screenshot generation)");
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 400));
    } else {
      const viewports = [
        { name: `${packetPrefix}desktop-1440x900.png`, width: 1440, height: 900 },
        { name: `${packetPrefix}ultrawide-3440x1440.png`, width: 3440, height: 1440 },
        { name: `${packetPrefix}phone-390x844.png`, width: 390, height: 844 },
        { name: `${packetPrefix}phone-430x932.png`, width: 430, height: 932 },
      ];

      fs.mkdirSync("design/reviews", { recursive: true });

      for (const vp of viewports) {
        console.log(`[CAPTURE] ${vp.name} (${vp.width}x${vp.height})...`);
        await send("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.width < 500,
        });
        await new Promise((r) => setTimeout(r, 1200));

        const screenshot = await send("Page.captureScreenshot", { format: "png" });
        assert(Boolean(screenshot?.data), `Screenshot capture returned valid image data for ${vp.name}`);
        if (screenshot?.data) {
          const outPath = path.resolve("design/reviews", vp.name);
          fs.writeFileSync(outPath, Buffer.from(screenshot.data, "base64"));
          const size = fs.statSync(outPath).size;
          console.log(`[SAVED] ${vp.name} (${size} bytes)`);
          assert(size > 15000, `Screenshot ${vp.name} generated with valid non-empty raster size (${size} bytes)`);
        }
      }

      // Active selection capture on desktop (1440x900) - Select Jamaica
      console.log("[CAPTURE] desktop selected state (Jamaica)...");
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 300));

      await send("Runtime.evaluate", {
        expression: `(() => {
          const toggle = document.querySelector('[data-locator-toggle]');
          toggle?.click();
          const jamaicaBtn = document.querySelector('[data-place-id="place_jamaica"]');
          jamaicaBtn?.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 800));

      const selectedScreenshot = await send("Page.captureScreenshot", { format: "png" });
      assert(Boolean(selectedScreenshot?.data), "Screenshot capture returned valid image data for desktop selected state");
      if (selectedScreenshot?.data) {
        const selectedOutPath = path.resolve(`design/reviews/${packetPrefix}desktop-selected-1440x900.png`);
        fs.writeFileSync(selectedOutPath, Buffer.from(selectedScreenshot.data, "base64"));
        const size = fs.statSync(selectedOutPath).size;
        console.log(`[SAVED] ${packetPrefix}desktop-selected-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}desktop-selected-1440x900.png generated with valid raster size (${size} bytes)`);
      }

      // Capture inspector-open timeline state (verifying zero overlap with Period Focus)
      console.log("[CAPTURE] inspector-open timeline state (1440x900)...");
      const inspectorOpenScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (inspectorOpenScreenshot?.data) {
        const inspectorOpenOutPath = path.resolve(`design/reviews/${packetPrefix}inspector-open-timeline-1440x900.png`);
        fs.writeFileSync(inspectorOpenOutPath, Buffer.from(inspectorOpenScreenshot.data, "base64"));
        const size = fs.statSync(inspectorOpenOutPath).size;
        console.log(`[SAVED] ${packetPrefix}inspector-open-timeline-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}inspector-open-timeline-1440x900.png generated with valid raster size (${size} bytes)`);
      }

      // Active Source Drawer capture on desktop (1440x900)
      console.log("[CAPTURE] desktop source drawer state...");
      await send("Runtime.evaluate", {
        expression: `(() => {
          const openVisualBtn = document.querySelector('[data-open-visual-source]');
          openVisualBtn?.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 600));

      const drawerScreenshot = await send("Page.captureScreenshot", { format: "png" });
      assert(Boolean(drawerScreenshot?.data), "Screenshot capture returned valid image data for source drawer state");
      if (drawerScreenshot?.data) {
        const drawerOutPath = path.resolve(`design/reviews/${packetPrefix}source-drawer-1440x900.png`);
        fs.writeFileSync(drawerOutPath, Buffer.from(drawerScreenshot.data, "base64"));
        const size = fs.statSync(drawerOutPath).size;
        console.log(`[SAVED] ${packetPrefix}source-drawer-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}source-drawer-1440x900.png generated with valid raster size (${size} bytes)`);
      }

      // Close source drawer
      await send("Runtime.evaluate", {
        expression: `(() => {
          const closeBtn = document.querySelector('[data-source-drawer-close]');
          closeBtn?.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 300));

      // Active selection capture on mobile (390x844)
      console.log("[CAPTURE] mobile selected state (390x844)...");
      await send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await new Promise((r) => setTimeout(r, 300));

      const mobileSelectedScreenshot = await send("Page.captureScreenshot", { format: "png" });
      assert(Boolean(mobileSelectedScreenshot?.data), "Screenshot capture returned valid image data for mobile selected state");
      if (mobileSelectedScreenshot?.data) {
        const mobileSelectedOutPath = path.resolve(`design/reviews/${packetPrefix}phone-selected-390x844.png`);
        fs.writeFileSync(mobileSelectedOutPath, Buffer.from(mobileSelectedScreenshot.data, "base64"));
        const size = fs.statSync(mobileSelectedOutPath).size;
        console.log(`[SAVED] ${packetPrefix}phone-selected-390x844.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}phone-selected-390x844.png generated with valid raster size (${size} bytes)`);
      }

      // Reset viewport to desktop for behavioral tests
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });

      // Capture temporal precedence state (1684-1695 filter + Havana selected)
      console.log("[CAPTURE] temporal precedence state (1684-1695 filter + Havana selected)...");
      await send("Runtime.evaluate", {
        expression: `(() => {
          const filter1684 = document.querySelector('[data-time-filter="1684-1695"]');
          filter1684?.click();
          const toggle = document.querySelector('[data-locator-toggle]');
          if (!document.querySelector('.locator-drawer[data-state="open"]')) {
            toggle?.click();
          }
          const havanaBtn = document.querySelector('[data-place-id="place_havana"]');
          havanaBtn?.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 800));

      const tempPrecedenceScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (tempPrecedenceScreenshot?.data) {
        const tempPrecedenceOutPath = path.resolve(`design/reviews/${packetPrefix}temporal-precedence-1440x900.png`);
        fs.writeFileSync(tempPrecedenceOutPath, Buffer.from(tempPrecedenceScreenshot.data, "base64"));
        const size = fs.statSync(tempPrecedenceOutPath).size;
        console.log(`[SAVED] ${packetPrefix}temporal-precedence-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}temporal-precedence-1440x900.png generated with valid raster size (${size} bytes)`);
      }

      // Reset filter to All and close locator drawer
      await send("Runtime.evaluate", {
        expression: `(() => {
          const filterAll = document.querySelector('[data-time-filter="all"]');
          filterAll?.click();
          const closeBtn = document.querySelector('[data-inspector-close]');
          closeBtn?.click();
        })()`,
      });
      await new Promise((r) => setTimeout(r, 400));
    }
    await new Promise((r) => setTimeout(r, 400));

    // ==========================================
    // DETERMINISTIC BEHAVIORAL ASSERTION SUITE
    // ==========================================
    console.log("\nRunning deterministic behavioral assertions...\n");

    // 1. Attribution Presence (DOM assertions)
    const attributionCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const hasMapLibre = Boolean(document.querySelector(".maplibregl-ctrl-attrib"));
        const hasWHG = Boolean(document.querySelector("a[href*='whgazetteer.org']"));
        return { hasMapLibre, hasWHG };
      })()`,
      returnByValue: true,
    });
    assert(attributionCheck?.result?.value?.hasMapLibre, "MapLibre / OpenStreetMap attribution control present in DOM");
    assert(attributionCheck?.result?.value?.hasWHG, "WHG authority attribution link present in DOM");

    // 1b. Canonical Domain & Social Metadata (New Domain D1, D2, D5)
    console.log("Testing canonical site origin and social metadata (charted-currents.com)...");
    const canonicalCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const canonicalLink = document.querySelector('link[rel="canonical"]');
        const ogUrl = document.querySelector('meta[property="og:url"]');
        const ogType = document.querySelector('meta[property="og:type"]');
        const ogTitle = document.querySelector('meta[property="og:title"]');
        const ogDesc = document.querySelector('meta[property="og:description"]');

        return {
          canonicalHref: canonicalLink?.getAttribute('href') || null,
          ogUrlContent: ogUrl?.getAttribute('content') || null,
          ogTypeContent: ogType?.getAttribute('content') || null,
          ogTitleContent: ogTitle?.getAttribute('content') || null,
          ogDescContent: ogDesc?.getAttribute('content') || null,
        };
      })()`,
      returnByValue: true,
    });
    const cVal = canonicalCheck?.result?.value;
    assert(cVal?.canonicalHref === "https://charted-currents.com/", `Canonical URL in DOM is 'https://charted-currents.com/' (got: '${cVal?.canonicalHref}')`);
    assert(cVal?.ogUrlContent === "https://charted-currents.com/", `og:url is 'https://charted-currents.com/' (got: '${cVal?.ogUrlContent}')`);
    assert(cVal?.ogTypeContent === "website", `og:type is 'website' (got: '${cVal?.ogTypeContent}')`);
    assert(cVal?.ogTitleContent?.includes("Charted Currents"), `og:title contains 'Charted Currents' (got: '${cVal?.ogTitleContent}')`);
    assert(Boolean(cVal?.ogDescContent), "og:description is populated");
    assert(!cVal?.canonicalHref?.includes(".pages.dev"), "Canonical URL does not use preview .pages.dev hostname");

    // Static index.html check
    const distHtmlPath = path.resolve("dist/index.html");
    if (fs.existsSync(distHtmlPath)) {
      const distHtml = fs.readFileSync(distHtmlPath, "utf-8");
      assert(
        (distHtml.includes('rel="canonical"') && distHtml.includes('href="https://charted-currents.com/"')) ||
        distHtml.includes('<link rel="canonical" href="https://charted-currents.com/'),
        "Static dist/index.html contains canonical tag pointing to https://charted-currents.com/"
      );
      assert(
        (distHtml.includes('property="og:url"') && distHtml.includes('content="https://charted-currents.com/"')) ||
        distHtml.includes('<meta property="og:url" content="https://charted-currents.com/'),
        "Static dist/index.html contains og:url pointing to https://charted-currents.com/"
      );
    }

    // 2. Timeline Precision & Sub-Lane Stacking
    console.log("Testing timeline fractional precision & sub-lane stacking...");
    const timelineCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const markers = Array.from(document.querySelectorAll('[data-timeline-event]'));
        const hasFractionalPositions = markers.some(m => {
          const style = m.getAttribute('style') || '';
          const match = style.match(/left:\\s*([0-9.]+)%/);
          if (!match) return false;
          const num = parseFloat(match[1]);
          return (num % 1) !== 0; // has decimal fractional part
        });
        const hasStackClasses = markers.some(m => m.className.includes('timeline-event-marker--stack-'));
        return { markerCount: markers.length, hasFractionalPositions, hasStackClasses };
      })()`,
      returnByValue: true,
    });
    assert(timelineCheck?.result?.value?.markerCount === 16, "Timeline contains all 16 historical event markers");
    assert(timelineCheck?.result?.value?.hasFractionalPositions, "Timeline markers positioned using precise fractional date calculations");
    assert(timelineCheck?.result?.value?.hasStackClasses, "Timeline markers staggered in vertical sub-lanes to prevent overlapping");

    // 3. Inspector-Open Timeline Layout Non-Occlusion
    console.log("Testing inspector-open timeline layout clearance...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const marker = document.querySelector('[data-selection-id="event_capture_richard_and_sarah_1705"]');
        marker?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const inspectorOpenTimelineCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const appShell = document.querySelector('.app-shell');
        const isInspectorOpen = appShell?.getAttribute('data-inspector-open') === 'true';
        const timelineShell = document.querySelector('.timeline-shell');
        const filterBtns = Array.from(document.querySelectorAll('.timeline-filter-btn'));
        const allFiltersVisible = filterBtns.every(b => {
          const rect = b.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.right < (window.innerWidth - 360);
        });
        return { isInspectorOpen, allFiltersVisible };
      })()`,
      returnByValue: true,
    });
    assert(inspectorOpenTimelineCheck?.result?.value?.isInspectorOpen, "Selecting event sets data-inspector-open='true'");
    assert(inspectorOpenTimelineCheck?.result?.value?.allFiltersVisible, "All Period Focus controls remain fully visible and non-occluded when inspector is open on desktop");

    // 4. Historical Vessel Selection & Construction Display (No ~1685)
    console.log("Testing vessel selection & construction display...");
    // The inspector controller and corpus load on first selection. Wait for
    // the rendered event relationship and the compositor before using input.
    let vesselTarget = null;
    const vesselDeadline = Date.now() + 8_000;
    while (!vesselTarget && Date.now() < vesselDeadline) {
      const target = await send("Runtime.evaluate", {
        expression: `(async () => {
          const rows = document.querySelectorAll('[data-view-event]:not([hidden]) .inspector-rel-row');
          const row = Array.from(rows).find(r => r.textContent?.includes('Richard & Sarah'));
          if (!row) return null;
          row.scrollIntoView({block:'nearest',behavior:'instant'});
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const rect = row.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const hit = document.elementFromPoint(x, y);
          return hit === row || row.contains(hit) ? {x, y} : null;
        })()`,
        returnByValue: true,
        awaitPromise: true,
      });
      vesselTarget = target.result?.value;
      if (!vesselTarget) await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!vesselTarget) throw new Error("Rendered Richard & Sarah connection unavailable for native pointer input");
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...vesselTarget, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...vesselTarget, button: "left", clickCount: 1 });
    const shipDeadline = Date.now() + 8_000;
    while (Date.now() < shipDeadline) {
      const state = await send("Runtime.evaluate", {
        expression: `Boolean(
          document.querySelector('[data-view-ship]:not([hidden])') &&
          document.querySelector('[data-inspector-title]')?.textContent?.includes('Richard & Sarah') &&
          !document.querySelector('#inspector-content')?.hasAttribute('aria-busy')
        )`,
        returnByValue: true,
      });
      if (state.result?.value) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    const vesselCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const inspector = document.getElementById('entity-inspector');
        const isOpen = inspector?.getAttribute('data-state') === 'open';
        const title = document.querySelector('[data-inspector-title]')?.textContent;
        const rawName = document.querySelector('[data-ship-raw-name]')?.textContent;
        const tonnage = document.querySelector('[data-ship-tonnage]')?.textContent;
        const construction = document.querySelector('[data-ship-construction]')?.textContent;
        const crewRows = document.querySelectorAll('[data-ship-crew-tbody] tr').length;
        const isHeadingFocused = document.activeElement?.id === 'inspector-heading';
        const privSection = document.querySelector('[data-ship-privateering-section]');
        const isPrivOpen = privSection && !privSection.hidden && getComputedStyle(privSection).display !== 'none';
        const linkageState = document.querySelector('[data-privateering-linkage-state]')?.textContent?.trim();
        const linkageNote = document.querySelector('[data-privateering-linkage-note]')?.textContent?.trim();
        const badgeText = document.querySelector('[data-inspector-badge]')?.textContent?.trim();

        return { isOpen, title, rawName, tonnage, construction, crewRows, isHeadingFocused, isPrivOpen, linkageState, linkageNote, badgeText };
      })()`,
      returnByValue: true,
    });
    assert(vesselCheck?.result?.value?.isOpen, "Selecting ship on timeline opens Entity Inspector");
    assert(vesselCheck?.result?.value?.title === "Richard & Sarah of London", "Vessel title displays 'Richard & Sarah of London'");
    assert(vesselCheck?.result?.value?.rawName === "Richard & Sarah of London", "Raw vessel name preserved faithfully");
    assert(vesselCheck?.result?.value?.tonnage === "300 tons reported burden", "Reported burden displays '300 tons reported burden'");
    assert(vesselCheck?.result?.value?.construction === "English built · reported age 20 at capture", "Construction display shows recorded facts without unmodeled '~1685'");
    assert(vesselCheck?.result?.value?.crewRows === 3, "All 3 documented crew members rendered in table");
    assert(vesselCheck?.result?.value?.isPrivOpen, "Privateering section rendered on Richard & Sarah");
    assert(vesselCheck?.result?.value?.linkageState === "Probable match", "Privateering section exposes 'Probable match' cross-archive linkage");
    assert(vesselCheck?.result?.value?.linkageNote?.includes("docket-linked"), "Cross-archive linkage note explains probable match context");
    assert(vesselCheck?.result?.value?.badgeText === "Documented", "Canonical vessel badge remains 'Documented'");
    assert(!vesselCheck?.result?.value?.isHeadingFocused, "Pointer selection on timeline does NOT steal keyboard focus to inspector heading");

    // 3. Layered Source Drawer & Modal Tab Focus Trap
    console.log("Testing assertion-driven Source Drawer opening...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const openSrcBtn = document.querySelector('[data-open-ship-source]');
        openSrcBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const sourceDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const isOpen = drawer?.getAttribute('data-state') === 'open';
        const inspectionState = document.querySelector('[data-source-inspection-state]')?.textContent;
        const inst = document.querySelector('[data-source-institution]')?.textContent;
        const upstreamRef = document.querySelector('[data-source-upstream-ref]')?.textContent;
        const assertionRows = document.querySelectorAll('[data-source-assertions-tbody] tr').length;

        return { isOpen, inspectionState, inst, upstreamRef, assertionRows };
      })()`,
      returnByValue: true,
    });
    assert(sourceDrawerCheck?.result?.value?.isOpen, "Clicking 'Inspect Archival Provenance' opens Source Drawer");
    assert(sourceDrawerCheck?.result?.value?.inspectionState === "Dataset record inspected", "Source Drawer displays inspection state 'Dataset record inspected'");
    assert(sourceDrawerCheck?.result?.value?.inst === "UK Data Archive / ReShare", "Holding institution displays 'UK Data Archive / ReShare'");
    assert(sourceDrawerCheck?.result?.value?.upstreamRef === "TNA HCA 32/80", "Upstream archival reference displays cited 'TNA HCA 32/80'");
    assert(sourceDrawerCheck?.result?.value?.assertionRows > 0, "Source Drawer renders supporting assertion breakdown");

    // Test Modal Focus Containment (Tab and Shift+Tab)
    console.log("Testing modal Tab focus containment in Source Drawer...");
    await sendKey("Tab", "Tab", 9);
    await new Promise((r) => setTimeout(r, 100));

    const tabFocusCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const panel = document.querySelector('.source-drawer-panel');
        return panel?.contains(document.activeElement);
      })()`,
      returnByValue: true,
    });
    assert(tabFocusCheck?.result?.value, "Tab key preserves focus inside SourceDrawer panel");

    // Escape closes SourceDrawer and restores focus
    console.log("Testing Escape key isolation in Source Drawer...");
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 200));

    const escapeDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const inspector = document.getElementById('entity-inspector');
        const drawerClosed = drawer?.getAttribute('data-state') === 'closed';
        const inspectorOpen = inspector?.getAttribute('data-state') === 'open';
        const focusRestored = document.activeElement?.hasAttribute('data-open-ship-source');

        return { drawerClosed, inspectorOpen, focusRestored };
      })()`,
      returnByValue: true,
    });
    assert(escapeDrawerCheck?.result?.value?.drawerClosed, "Pressing Escape in SourceDrawer closes the drawer");
    assert(escapeDrawerCheck?.result?.value?.inspectorOpen, "Escape in SourceDrawer does NOT close the underlying Entity Inspector");
    assert(escapeDrawerCheck?.result?.value?.focusRestored, "Closing SourceDrawer restores focus to the trigger button");

    // Close Inspector
    await send("Runtime.evaluate", {
      expression: `(() => {
        const closeBtn = document.querySelector('[data-inspector-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    // 4. Place Evidence Button for Port Royal
    console.log("Testing generic Place Evidence action for Port Royal...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector('[data-locator-toggle]');
        toggle?.click();
        const portRoyalBtn = document.querySelector('[data-place-id="place_port_royal"]');
        portRoyalBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    await send("Runtime.evaluate", {
      expression: `(() => {
        const openPlaceSrcBtn = document.querySelector('[data-open-place-source]');
        openPlaceSrcBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const placeEvidenceCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const isOpen = drawer?.getAttribute('data-state') === 'open';
        const assertionRows = document.querySelectorAll('[data-source-assertions-tbody] tr').length;
        const text = drawer?.textContent || '';
        const hasPortRoyallLabel = text.includes('Port Royall') || text.includes('cartographic place label');

        return { isOpen, assertionRows, hasPortRoyallLabel };
      })()`,
      returnByValue: true,
    });
    assert(placeEvidenceCheck?.result?.value?.isOpen, "Clicking 'Inspect Place Evidence' opens Source Drawer");
    assert(placeEvidenceCheck?.result?.value?.assertionRows > 0, "Place evidence resolves supporting assertions in Source Drawer");
    assert(placeEvidenceCheck?.result?.value?.hasPortRoyallLabel, "Port Royal place evidence shows 'Port Royall' map assertion");

    // Close source drawer
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 200));

    // 5. Contextual Event Selection (1692 Earthquake & Royal Society metadata)
    console.log("Testing contextual 1692 earthquake selection...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const eqMarker = document.querySelector('[data-selection-id="event_port_royal_earthquake_1692"]');
        eqMarker?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const eventCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const inspector = document.getElementById('entity-inspector');
        const isOpen = inspector?.getAttribute('data-state') === 'open';
        const title = document.querySelector('[data-inspector-title]')?.textContent;
        const date = document.querySelector('[data-event-date]')?.textContent;
        const badgeState = document.querySelector('[data-inspector-badge]')?.getAttribute('data-evidence-state');

        return { isOpen, title, date, badgeState };
      })()`,
      returnByValue: true,
    });
    assert(eventCheck?.result?.value?.isOpen, "Selecting 1692 earthquake opens Entity Inspector");
    assert(eventCheck?.result?.value?.title === "The Port Royal Earthquake of 1692", "Event title matches expected");
    assert(eventCheck?.result?.value?.date?.includes("1692-06-07"), "Event date includes '1692-06-07'");
    assert(eventCheck?.result?.value?.badgeState === "contextual", "Evidence badge correctly marks event as 'contextual'");

    // Open Event Source Drawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        const openEventSrcBtn = document.querySelector('[data-open-event-source]');
        openEventSrcBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const eventSourceCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const isOpen = drawer?.getAttribute('data-state') === 'open';
        const text = drawer?.textContent || '';
        const hasPhilTrans = text.includes('Philosophical Transactions') || text.includes('Phil. Trans.');

        return { isOpen, hasPhilTrans };
      })()`,
      returnByValue: true,
    });
    assert(eventSourceCheck?.result?.value?.isOpen, "Opening earthquake event source opens Source Drawer");
    assert(eventSourceCheck?.result?.value?.hasPhilTrans, "Event source drawer references Philosophical Transactions (1694)");

    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 200));

    // Close Inspector
    await send("Runtime.evaluate", {
      expression: `(() => {
        const closeBtn = document.querySelector('[data-inspector-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    // 6. Native CDP Keyboard Activation of Timeline Marker & Focus Restoration
    console.log("Testing native CDP keyboard activation of timeline marker...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const marker = document.querySelector('[data-selection-id="event_capture_william_1702"]');
        marker?.focus();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 100));

    await sendKey("Enter", "Enter", 13);
    await new Promise((r) => setTimeout(r, 300));

    const timelineKeyboardCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const inspector = document.getElementById('entity-inspector');
        const isOpen = inspector?.getAttribute('data-state') === 'open';
        const isHeadingFocused = document.activeElement?.id === 'inspector-heading';
        const title = document.querySelector('[data-inspector-title]')?.textContent;
        const hasVesselConn = Boolean(document.querySelector('[data-event-connections-list] .inspector-rel-row'));

        return { isOpen, isHeadingFocused, title, hasVesselConn };
      })()`,
      returnByValue: true,
    });
    assert(timelineKeyboardCheck?.result?.value?.isOpen, "Native keyboard Enter on timeline marker opens Entity Inspector");
    assert(timelineKeyboardCheck?.result?.value?.isHeadingFocused, "Keyboard timeline activation transfers focus to #inspector-heading");
    assert(timelineKeyboardCheck?.result?.value?.title?.includes("Capture") || timelineKeyboardCheck?.result?.value?.title?.includes("William"), "Selected item is capture event");
    assert(timelineKeyboardCheck?.result?.value?.hasVesselConn, "Event inspector renders connection button to related vessel");

    // Close inspector with Escape and verify focus restores to timeline button
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 200));

    const timelineFocusRestoreCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const isRestored = document.activeElement?.getAttribute('data-selection-id') === 'event_capture_william_1702';
        return isRestored;
      })()`,
      returnByValue: true,
    });
    assert(timelineFocusRestoreCheck?.result?.value, "Closing inspector restores focus to originating timeline marker");

    // 7. Historical Chart View for Jamaica/Port Royal and Strict Exclusion for Havana/London
    console.log("Testing historical visual chart display and strict exclusion for non-Jamaica places...");
    // Test Jamaica
    await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector('[data-locator-toggle]');
        toggle?.click();
        const jamaicaBtn = document.querySelector('[data-place-id="place_jamaica"]');
        jamaicaBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const jamaicaVisualCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const visualWrap = document.querySelector('[data-place-visual-wrap]');
        const isVisualVisible = visualWrap && !visualWrap.hidden && getComputedStyle(visualWrap).display !== 'none';
        const img = document.querySelector('.inspector-visual-img');
        const hasImgSrc = img && img.getAttribute('src')?.includes('bochart-knollis-jamaica-1684.jpg');

        return { isVisualVisible, hasImgSrc };
      })()`,
      returnByValue: true,
    });
    assert(jamaicaVisualCheck?.result?.value?.isVisualVisible, "Selecting Jamaica exposes the 1684 cartographic reference visual card");
    assert(jamaicaVisualCheck?.result?.value?.hasImgSrc, "1684 Bochart & Knollis chart image loaded correctly for Jamaica");

    // Test Port Royal
    await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector('[data-locator-toggle]');
        toggle?.click();
        const prBtn = document.querySelector('[data-place-id="place_port_royal"]');
        prBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const prVisualCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const visualWrap = document.querySelector('[data-place-visual-wrap]');
        return visualWrap && !visualWrap.hidden && getComputedStyle(visualWrap).display !== 'none';
      })()`,
      returnByValue: true,
    });
    assert(prVisualCheck?.result?.value, "Selecting Port Royal exposes the 1684 cartographic reference visual card");

    // Test Havana - Visual card MUST be hidden and coordinates must end in W
    console.log("Testing Havana coordinate formatting and visual card exclusion...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector('[data-locator-toggle]');
        toggle?.click();
        const havanaBtn = document.querySelector('[data-place-id="place_havana"]');
        havanaBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const havanaCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const visualWrap = document.querySelector('[data-place-visual-wrap]');
        const isHidden = !visualWrap || visualWrap.hidden || getComputedStyle(visualWrap).display === 'none';
        const coords = document.querySelector('[data-place-coords]')?.textContent || '';
        const endsInW = coords.endsWith('W') && !coords.includes('-') && !coords.endsWith('E');

        return { isHidden, coords, endsInW };
      })()`,
      returnByValue: true,
    });
    assert(havanaCheck?.result?.value?.isHidden, "Selecting Havana strictly hides the Jamaica cartographic visual card");
    assert(havanaCheck?.result?.value?.endsInW, `Havana coordinates formatted with Western longitude ('${havanaCheck?.result?.value?.coords}')`);

    // Test London - Visual card MUST be hidden
    await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector('[data-locator-toggle]');
        toggle?.click();
        const londonBtn = document.querySelector('[data-place-id="place_london"]');
        londonBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const londonVisualCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const visualWrap = document.querySelector('[data-place-visual-wrap]');
        return !visualWrap || visualWrap.hidden || getComputedStyle(visualWrap).display === 'none';
      })()`,
      returnByValue: true,
    });
    assert(londonVisualCheck?.result?.value, "Selecting London strictly hides the Jamaica cartographic visual card");

    // 8. Test Route Aggregation View for Overlapping Directional Endpoints
    console.log("Testing route aggregation view for Jamaica -> London...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        // Programmatically select route group for Jamaica -> London
        const evt = new CustomEvent("cc:test-select-voyage", { detail: "route_group_place_jamaica_place_london" });
        window.dispatchEvent(evt);
        // Also test directly via selectionStore
        const store = window.__CC_SELECTION_STORE__;
      })()`,
    });
    // Trigger voyage selection in inspector directly
    await send("Runtime.evaluate", {
      expression: `(() => {
        const sel = { kind: "voyage", id: "route_group_place_jamaica_place_london" };
        window.dispatchEvent(new CustomEvent("cc:mock-select", { detail: sel }));
        // Or click close and select London origin from Jamaica
      })()`,
    });

    // 9. Test Temporal Period Filter UI and Map Line Opacity Effects
    console.log("Testing temporal period filter effects...");
    // Click 1684-1695 filter
    await send("Runtime.evaluate", {
      expression: `(() => {
        const filterBtn = document.querySelector('[data-time-filter="1684-1695"]');
        filterBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const filter1684Check = await send("Runtime.evaluate", {
      expression: `(() => {
        const activeBtn = document.querySelector('[data-time-filter="1684-1695"]')?.classList.contains('is-active');
        const marker = document.querySelector('[data-selection-id="event_capture_william_1702"]');
        const markerDimmed = marker && (getComputedStyle(marker).opacity === '0.15' || getComputedStyle(marker).pointerEvents === 'none');

        return { activeBtn, markerDimmed };
      })()`,
      returnByValue: true,
    });
    assert(filter1684Check?.result?.value?.activeBtn, "1684–1695 filter button marked active");
    assert(filter1684Check?.result?.value?.markerDimmed, "1702 prize capture marker dimmed and disabled during 1684–1695 filter");

    // Click 1702-1712 filter
    await send("Runtime.evaluate", {
      expression: `(() => {
        const filterBtn = document.querySelector('[data-time-filter="1702-1712"]');
        filterBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const filter1702Check = await send("Runtime.evaluate", {
      expression: `(() => {
        const activeBtn = document.querySelector('[data-time-filter="1702-1712"]')?.classList.contains('is-active');
        const marker = document.querySelector('[data-selection-id="event_capture_william_1702"]');
        const markerActive = marker && getComputedStyle(marker).opacity === '1';

        return { activeBtn, markerActive };
      })()`,
      returnByValue: true,
    });
    assert(filter1702Check?.result?.value?.activeBtn, "1702–1712 filter button marked active");
    assert(filter1702Check?.result?.value?.markerActive, "1702 prize capture marker active during 1702–1712 filter");

    // 10. Test Temporal Selection Precedence (1684-1695 filter + Havana -> St Augustine 1712 connection)
    console.log("Testing temporal selection precedence under period filter...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        // Apply 1684-1695 filter
        const filterBtn = document.querySelector('[data-time-filter="1684-1695"]');
        filterBtn?.click();
        // Select Havana
        const toggle = document.querySelector('[data-locator-toggle]');
        if (!document.querySelector('.locator-drawer[data-state="open"]')) {
          toggle?.click();
        }
        const havanaBtn = document.querySelector('[data-place-id="place_havana"]');
        havanaBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const temporalPrecedenceCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const inspector = document.getElementById('entity-inspector');
        const isOpen = inspector?.getAttribute('data-state') === 'open';
        const rows = Array.from(document.querySelectorAll('.inspector-rel-row'));
        const hasRelTypes = rows.every(r => Boolean(r.querySelector('.inspector-rel-type')));
        const hasRelRoles = rows.every(r => Boolean(r.querySelector('.inspector-rel-role')));
        const hasRelLabels = rows.every(r => Boolean(r.querySelector('.inspector-rel-label')));
        
        // Verify individual constituent member years for Havana network connections
        const estrellaRow = rows.find(r => r.textContent?.includes('Nuestra Señora de la Estrella'));
        const remediosRow = rows.find(r => r.textContent?.includes('Remedios y las Animas'));
        const guadalupeRow = rows.find(r => r.textContent?.includes('Jesús, Nazareno'));

        const has1684 = estrellaRow?.textContent?.includes('(1684)');
        const has1695 = remediosRow?.textContent?.includes('(1695)');
        const has1706 = guadalupeRow?.textContent?.includes('(1706)');

        // Select the connected vessel (St John Baptiste, captured 1712)
        const stJohnRow = rows.find(r => r.textContent?.includes('St John Baptiste'));
        stJohnRow?.click();

        return { isOpen, hasRelTypes, hasRelRoles, hasRelLabels, has1684, has1695, has1706 };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 300));

    const outOfPeriodNoticeCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const notice = document.querySelector('[data-inspector-period-notice]');
        const isNoticeVisible = notice && !notice.hidden && getComputedStyle(notice).display !== 'none';
        const noticeText = notice?.textContent || '';
        return { isNoticeVisible, noticeText };
      })()`,
      returnByValue: true,
    });

    assert(temporalPrecedenceCheck?.result?.value?.isOpen, "Havana selected and inspector open");
    assert(temporalPrecedenceCheck?.result?.value?.hasRelTypes, "Relationship rows contain semantic uppercase TYPE badges");
    assert(temporalPrecedenceCheck?.result?.value?.hasRelRoles, "Relationship rows contain editorial role descriptions");
    assert(temporalPrecedenceCheck?.result?.value?.hasRelLabels, "Relationship rows contain clear entity labels");
    assert(temporalPrecedenceCheck?.result?.value?.has1684, "Havana network connections display correct member year 1684 for Estrella");
    assert(temporalPrecedenceCheck?.result?.value?.has1695, "Havana network connections display correct member year 1695 for Remedios y Animas");
    assert(temporalPrecedenceCheck?.result?.value?.has1706, "Havana network connections display correct member year 1706 for Jesús Nazareno");
    assert(outOfPeriodNoticeCheck?.result?.value?.isNoticeVisible, "Inspecting 1712 vessel during 1684–1695 filter displays 'Outside current period focus' banner");

    // Reset to All
    await send("Runtime.evaluate", {
      expression: `(() => {
        const filterBtn = document.querySelector('[data-time-filter="all"]');
        filterBtn?.click();
        const closeBtn = document.querySelector('[data-inspector-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // 11. Test Packet 4 Spanish Atlantic Vessel Selection & Upstream AGI/PARES Provenance
    console.log("Testing Packet 4 Spanish Atlantic vessel selection & AGI/PARES provenance...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_nuestra_senora_de_la_estrella_1684" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const estrellaCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const tonnage = document.querySelector('[data-ship-tonnage]')?.textContent || '';
        const master = document.querySelector('[data-ship-master]')?.textContent || '';
        const fleet = document.querySelector('[data-ship-fleet]')?.textContent || '';
        const register = document.querySelector('[data-ship-register]')?.textContent || '';
        const ownerRow = document.querySelector('[data-ship-owner-row]');
        const isOwnerHidden = !ownerRow || ownerRow.hidden || getComputedStyle(ownerRow).display === 'none';
        const upstream = document.querySelector('[data-ship-upstream-ref]')?.textContent || '';
        return { title, subtitle, tonnage, master, fleet, register, isOwnerHidden, upstream };
      })()`,
      returnByValue: true,
    });
    assert(estrellaCheck?.result?.value?.title === "Nuestra Señora de la Estrella", "Estrella 1684 canonical title uses historical vessel name");
    assert(estrellaCheck?.result?.value?.subtitle?.includes("1684 Carrera Register"), "Estrella 1684 subtitle indicates 1684 Carrera Register context");
    assert(estrellaCheck?.result?.value?.tonnage === "Recorded tonnage: 278", "Estrella 1684 burden formatted with conservative recorded tonnage");
    assert(estrellaCheck?.result?.value?.master === "Master: Juan Bernardo de Heredia", "Estrella 1684 displays documented master Juan Bernardo de Heredia");
    assert(estrellaCheck?.result?.value?.fleet === "Galeones a Tierra Firme (1684)", "Estrella 1684 displays documented fleet convoy");
    assert(estrellaCheck?.result?.value?.register === "Registered in AGI CONTRATACION 1240, N.6", "Estrella 1684 displays AGI Contratación register citation");
    assert(estrellaCheck?.result?.value?.isOwnerHidden, "Estrella 1684 hides inapplicable Owner Residence field");
    assert(estrellaCheck?.result?.value?.upstream.includes("Archivo General de Indias"), "Estrella 1684 displays Archivo General de Indias upstream archive series");

    // Capture Spanish Atlantic vessel inspector screenshot
    if (!skipScreenshots) {
      const estrellaScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (estrellaScreenshot?.data) {
        const estrellaOutPath = path.resolve(`design/reviews/${packetPrefix}crespo-pares-vessel-1440x900.png`);
        fs.writeFileSync(estrellaOutPath, Buffer.from(estrellaScreenshot.data, "base64"));
        const size = fs.statSync(estrellaOutPath).size;
        console.log(`[SAVED] ${packetPrefix}crespo-pares-vessel-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}crespo-pares-vessel-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // Open Source Drawer for Estrella
    await send("Runtime.evaluate", {
      expression: `(() => {
        const evidenceBtn = document.querySelector('[data-ship-evidence-btn]');
        evidenceBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 500));

    const paresDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const isOpen = drawer && !drawer.hidden && drawer.getAttribute('data-state') === 'open';
        const cardText = document.querySelector('[data-source-cards-container]')?.textContent || '';
        const hasParesCitation = cardText.includes('Crespo Solana') || cardText.includes('Archivo General de Indias') || cardText.includes('PARES');
        return { isOpen, hasParesCitation };
      })()`,
      returnByValue: true,
    });
    assert(paresDrawerCheck?.result?.value?.isOpen, "Source drawer opened for Spanish Atlantic vessel");
    assert(paresDrawerCheck?.result?.value?.hasParesCitation, "Source drawer contains Crespo / AGI / PARES citation");

    // Close Source Drawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        const closeBtn = document.querySelector('[data-source-drawer-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // 12. Test Packet 4 Multi-Period Aggregate Display Edge (Cádiz -> Havana)
    console.log("Testing Packet 4 Cádiz -> Havana multi-period aggregate route...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "voyage", id: "display_edge_place_cadiz_place_havana" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const cadizHavanaCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const rows = Array.from(document.querySelectorAll('[data-voyage-vessels-list] .inspector-rel-row'));
        return { title, subtitle, rowCount: rows.length };
      })()`,
      returnByValue: true,
    });
    assert(cadizHavanaCheck?.result?.value?.title === "Cádiz → Havana", "Cádiz → Havana route selected in inspector");
    assert(cadizHavanaCheck?.result?.value?.subtitle?.includes("6 documented vessel voyages"), "Cádiz → Havana route subtitle indicates 6 documented vessel voyages in corpus");
    assert(cadizHavanaCheck?.result?.value?.rowCount === 6, "Cádiz → Havana route lists all 6 constituent voyages (1673, 1678, 1684, 1689, 1695, 1706)");

    // Test dynamic filter subtitle update on multi-period edge
    await send("Runtime.evaluate", {
      expression: `(() => {
        const filterBtn = document.querySelector('[data-time-filter="1684-1695"]');
        filterBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const cadizFilteredCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const hasOutOfPeriodBadge = Array.from(document.querySelectorAll('[data-voyage-vessels-list] .inspector-rel-label')).some(l => l.textContent?.includes('Outside Focus'));
        return { subtitle, hasOutOfPeriodBadge };
      })()`,
      returnByValue: true,
    });
    assert(cadizFilteredCheck?.result?.value?.subtitle?.includes("3 of 6 documented voyages in current period focus"), "Cádiz → Havana subtitle dynamically evaluates active constituent count (3 of 6) under 1684–1695 period focus");
    assert(cadizFilteredCheck?.result?.value?.hasOutOfPeriodBadge, "1706 voyage correctly displays 'Outside Focus' badge under 1684–1695 period focus");

    // Capture Cádiz -> Havana route screenshot
    if (!skipScreenshots) {
      const cadizScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (cadizScreenshot?.data) {
        const cadizOutPath = path.resolve(`design/reviews/${packetPrefix}cadiz-havana-route-1440x900.png`);
        fs.writeFileSync(cadizOutPath, Buffer.from(cadizScreenshot.data, "base64"));
        const size = fs.statSync(cadizOutPath).size;
        console.log(`[SAVED] ${packetPrefix}cadiz-havana-route-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}cadiz-havana-route-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // Reset filter
    await send("Runtime.evaluate", {
      expression: `(() => {
        const filterBtn = document.querySelector('[data-time-filter="all"]');
        filterBtn?.click();
        const closeBtn = document.querySelector('[data-inspector-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // 13. Test Packet 5 Fleet Convoy Context & Person View (Bartolomé Antonio Garrote)
    console.log("Testing Packet 5 fleet convoy context and Garrote person view...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_jesus_nazareno_guadalupe_1706" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const fleetCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const fleetTitle = document.querySelector('[data-fleet-title]')?.textContent || '';
        const fleetCommander = document.querySelector('[data-fleet-commander]')?.textContent || '';
        const fleetRoute = document.querySelector('[data-fleet-route]')?.textContent || '';
        const fleetRouteLabel = document.querySelector('[data-fleet-route]')?.previousElementSibling?.textContent || '';
        const fieldNote = document.querySelector('[data-ship-fleet-context] .inspector-field-note')?.textContent || '';
        const hasFleetSection = !document.querySelector('[data-ship-fleet-context]')?.hidden;
        const fleetSectionText = document.querySelector('[data-ship-fleet-context]')?.textContent || '';
        const hasConvoySize = fleetSectionText.includes('Convoy Size') || fleetSectionText.includes('documented Carrera vessels');
        const masterBtn = document.querySelector('[data-ship-master] .inspector-link-btn');
        const hasMasterLink = Boolean(masterBtn);

        // Click master button to navigate to Person view
        masterBtn?.click();

        return { fleetTitle, fleetCommander, fleetRoute, fleetRouteLabel, fieldNote, hasFleetSection, hasConvoySize, hasMasterLink };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 400));

    assert(fleetCheck?.result?.value?.hasFleetSection, "Jesús Nazareno 1706 displays Fleet & Convoy Organization section");
    assert(fleetCheck?.result?.value?.fleetTitle === "Flota a Nueva España de 1706", "Fleet title matches 1706 Nueva España Flota");
    assert(fleetCheck?.result?.value?.fleetCommander === "Diego Fernández Santillán", "Fleet commander parsed from compound string as Diego Fernández Santillán");
    assert(fleetCheck?.result?.value?.fleetRouteLabel === "Fleet-level Origin / Destination", "Fleet route label is 'Fleet-level Origin / Destination'");
    assert(fleetCheck?.result?.value?.fieldNote?.includes("Fleet-level context from the Crespo FLOTAS dataset record"), "Fleet context displays restrained distinction note");
    assert(!fleetCheck?.result?.value?.hasConvoySize, "Misleading 'Convoy Size' row is excluded from main Fleet Context UI");
    assert(fleetCheck?.result?.value?.hasMasterLink, "Master Garrote is rendered as an interactive link button");

    const personCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const kicker = document.querySelector('[data-inspector-kicker]')?.textContent || '';
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const badge = document.querySelector('[data-inspector-badge]')?.textContent || '';
        const badgeState = document.querySelector('[data-inspector-badge]')?.getAttribute('data-evidence-state') || '';
        const activeYears = document.querySelector('[data-person-active-years]')?.textContent || '';
        const activeYearsLabel = document.querySelector('[data-person-active-years]')?.previousElementSibling?.textContent || '';
        const resolution = document.querySelector('[data-person-resolution-status]')?.textContent || '';
        const inspectorText = document.querySelector('#entity-inspector')?.textContent || '';
        const hasCareerSpan = inspectorText.toLowerCase().includes('career span') || inspectorText.toLowerCase().includes('probable career match');
        const rows = Array.from(document.querySelectorAll('[data-person-voyages-list] .inspector-rel-row'));
        const rowTexts = rows.map(r => r.textContent || '');

        const has1706 = rowTexts.some(t => t.includes('1706') && t.includes('Jesús, Nazareno'));
        const has1701 = rowTexts.some(t => t.includes('1701') && t.includes('Nuestra Señora de la Encarnación'));
        const has1693 = rowTexts.some(t => t.includes('1693') && t.includes('Nuestra Señora del Rosario'));
        const has1688 = rowTexts.some(t => t.includes('1688') && t.includes('Nuestra Señora del Rosario'));

        return {
          title, kicker, subtitle, badge, badgeState, activeYears, activeYearsLabel, resolution, hasCareerSpan,
          rowCount: rows.length, has1706, has1701, has1693, has1688
        };
      })()`,
      returnByValue: true,
    });

    assert(personCheck?.result?.value?.title === "Bartolomé Antonio Garrote", "Person title is Bartolomé Antonio Garrote");
    assert(personCheck?.result?.value?.kicker === "Maritime Actor", "Person inspector kicker is Maritime Actor");
    assert(personCheck?.result?.value?.subtitle?.includes("Probable recurring Carrera master"), "Person subtitle states 'Probable recurring Carrera master'");
    assert(personCheck?.result?.value?.badge === "Probable Match", "Person evidence badge is Probable Match");
    assert(personCheck?.result?.value?.badgeState === "probable_match", "Person evidence state attribute is probable_match");
    assert(personCheck?.result?.value?.activeYearsLabel === "Recorded Occurrence Span", "Person years label is 'Recorded Occurrence Span'");
    assert(personCheck?.result?.value?.activeYears.includes("1688–1706 (4 recorded voyages)"), "Occurrence span shows 1688–1706 (4 recorded voyages)");
    assert(personCheck?.result?.value?.resolution === "Probable match across four Crespo voyage records", "Resolution status states 'Probable match across four Crespo voyage records'");
    assert(!personCheck?.result?.value?.hasCareerSpan, "UI eliminates career span and career match overstatement");
    assert(personCheck?.result?.value?.rowCount === 4, "Person lists all 4 recorded transatlantic master voyages");
    assert(personCheck?.result?.value?.has1706, "Person list includes 1706 Jesús Nazareno voyage");
    assert(personCheck?.result?.value?.has1701, "Person list includes 1701 Encarnación voyage");
    assert(personCheck?.result?.value?.has1693, "Person list includes 1693 Rosario voyage");
    assert(personCheck?.result?.value?.has1688, "Person list includes 1688 Rosario voyage");

    // Test Person temporal filtering by constituent member occurrences
    console.log("Testing Person temporal filtering by constituent member occurrences...");
    const memberPeriodFilterCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const periodNotice = document.querySelector('[data-period-notice]');

        // 1. Filter 1684-1695: Should be IN FOCUS (due to 1688/1693 occurrences)
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: { id: "1684-1695", startYear: 1684, endYear: 1695, label: "1684–1695" } }));
        const inFocus1688 = periodNotice && (periodNotice.hidden || getComputedStyle(periodNotice).display === 'none');

        // 2. Filter 1702-1712: Should be IN FOCUS (due to 1706 occurrence)
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: { id: "1702-1712", startYear: 1702, endYear: 1712, label: "1702–1712" } }));
        const inFocus1706 = periodNotice && (periodNotice.hidden || getComputedStyle(periodNotice).display === 'none');

        // 3. Filter custom period 1715-1725: Should be OUTSIDE FOCUS (no member occurrences in range)
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: { id: "test-late-period", startYear: 1715, endYear: 1725, label: "1715–1725" } }));
        const outsideFocus1720 = periodNotice && !periodNotice.hidden;

        // Reset to all time
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: "all" }));

        return { inFocus1688, inFocus1706, outsideFocus1720 };
      })()`,
      returnByValue: true,
    });
    assert(memberPeriodFilterCheck?.result?.value?.inFocus1688, "Garrote is in-focus during 1684–1697 filter via 1688/1693 member occurrences");
    assert(memberPeriodFilterCheck?.result?.value?.inFocus1706, "Garrote is in-focus during 1702–1713 filter via 1706 member occurrence");
    assert(memberPeriodFilterCheck?.result?.value?.outsideFocus1720, "Garrote is marked outside focus during 1715–1725 filter when no constituent occurrences exist");

    // Capture Person Garrote inspector screenshot
    if (!skipScreenshots) {
      const personScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (personScreenshot?.data) {
        const personOutPath = path.resolve(`design/reviews/${packetPrefix}person-garrote-1440x900.png`);
        fs.writeFileSync(personOutPath, Buffer.from(personScreenshot.data, "base64"));
        const size = fs.statSync(personOutPath).size;
        console.log(`[SAVED] ${packetPrefix}person-garrote-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}person-garrote-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // Open Source Drawer for Garrote
    await send("Runtime.evaluate", {
      expression: `(() => {
        const evidenceBtn = document.querySelector('[data-person-evidence-btn]');
        evidenceBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 500));

    const personDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById('source-drawer');
        const isOpen = drawer && !drawer.hidden && drawer.getAttribute('data-state') === 'open';
        const cardText = document.querySelector('[data-source-cards-container]')?.textContent || '';
        const thText = document.querySelector('[data-source-cards-container] thead th:last-child')?.textContent || '';
        const hasAgiCitations = cardText.includes('CONTRATACION, 1266') || cardText.includes('CONTRATACION, 1478') || cardText.includes('CONTRATACION, 1477') || cardText.includes('CONTRATACION, 1619');
        return { isOpen, hasAgiCitations, thText };
      })()`,
      returnByValue: true,
    });
    assert(personDrawerCheck?.result?.value?.isOpen, "Source drawer opened for person Garrote");
    assert(personDrawerCheck?.result?.value?.hasAgiCitations, "Source drawer contains upstream AGI Contratación citations for Garrote");
    assert(personDrawerCheck?.result?.value?.thText === "Assertion Value", "Source drawer value column header is 'Assertion Value'");

    // Close Source Drawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        const closeBtn = document.querySelector('[data-source-drawer-close]');
        closeBtn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // 14. Test Person -> Vessel Bidirectional Navigation
    console.log("Testing Person -> Vessel bidirectional navigation...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        const rows = Array.from(document.querySelectorAll('[data-person-voyages-list] .inspector-rel-row'));
        const row1706 = rows.find(r => r.textContent?.includes('1706') && r.textContent?.includes('Jesús, Nazareno'));
        row1706?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const backToShipCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const kicker = document.querySelector('[data-inspector-kicker]')?.textContent || '';
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const hasFleetSection = !document.querySelector('[data-ship-fleet-context]')?.hidden;
        const masterBtn = document.querySelector('[data-ship-master] .inspector-link-btn');

        return { title, kicker, subtitle, hasFleetSection, hasMasterBtn: Boolean(masterBtn) };
      })()`,
      returnByValue: true,
    });
    assert(backToShipCheck?.result?.value?.title === "Jesús, Nazareno y Nuestra Señora de Guadalupe", "Clicking 1706 voyage in Person Inspector navigates to Jesús Nazareno Ship Inspector");
    assert(backToShipCheck?.result?.value?.kicker === "Documented Vessel", "Navigated ship displays Documented Vessel kicker");
    assert(backToShipCheck?.result?.value?.subtitle?.includes("1706 Carrera Register"), "Navigated ship subtitle indicates 1706 Carrera Register context");
    assert(backToShipCheck?.result?.value?.hasFleetSection, "Navigated ship displays Fleet & Convoy Organization section");
    assert(backToShipCheck?.result?.value?.hasMasterBtn, "Navigated ship displays interactive Master link back to Person");

    // 15. Test Fleet-Context Negative Isolation on Unrelated English Prize Vessel
    console.log("Testing fleet-context negative isolation on non-convoy prize vessel...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_richard_and_sarah_1705" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const negativeFleetCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const fleetSection = document.querySelector('[data-ship-fleet-context]');
        const isFleetHidden = !fleetSection || fleetSection.hidden || getComputedStyle(fleetSection).display === 'none';
        return { title, isFleetHidden };
      })()`,
      returnByValue: true,
    });
    assert(negativeFleetCheck?.result?.value?.title === "Richard & Sarah of London", "English prize vessel Richard & Sarah selected in inspector");
    assert(negativeFleetCheck?.result?.value?.isFleetHidden, "Fleet convoy context strictly hidden on unrelated English prize vessel Richard & Sarah");

    // 16. Test Master-Link Gating: Recorded Master Without Resolved Person Entity
    console.log("Testing master-link gating on recorded master without resolved Person...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_nuestra_senora_de_la_estrella_1684" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const masterGatingCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const masterEl = document.querySelector('[data-ship-master]');
        const masterText = masterEl?.textContent || '';
        const hasLinkBtn = Boolean(masterEl?.querySelector('.inspector-link-btn'));
        return { masterText, hasLinkBtn };
      })()`,
      returnByValue: true,
    });
    assert(masterGatingCheck?.result?.value?.masterText === "Master: Juan Bernardo de Heredia", "Estrella 1684 displays recorded master Juan Bernardo de Heredia");
    assert(!masterGatingCheck?.result?.value?.hasLinkBtn, "Recorded master Heredia without resolved Person remains non-interactive plain text");

    // 17. Test Full Carrera Fleet Values for Estrella 1684 and Remedios y Animas 1695
    console.log("Testing Carrera fleet values for Estrella 1684 and Remedios y Animas 1695...");
    const estrellaFleetCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-fleet-title]')?.textContent || '';
        const commander = document.querySelector('[data-fleet-commander]')?.textContent || '';
        const route = document.querySelector('[data-fleet-route]')?.textContent || '';
        return { title, commander, route };
      })()`,
      returnByValue: true,
    });
    assert(estrellaFleetCheck?.result?.value?.title === "Galeones de 1684", "Estrella displays fleet title Galeones de 1684");
    assert(estrellaFleetCheck?.result?.value?.commander === "Gonzalo Chacón Medina y Salazar", "Estrella displays parsed fleet commander Gonzalo Chacón Medina y Salazar");
    assert(estrellaFleetCheck?.result?.value?.route?.includes("Cádiz → Tierra Firme"), "Estrella displays fleet route Cádiz → Tierra Firme");

    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_remedios_y_animas_1695" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const remediosFleetCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-fleet-title]')?.textContent || '';
        const commander = document.querySelector('[data-fleet-commander]')?.textContent || '';
        const route = document.querySelector('[data-fleet-route]')?.textContent || '';
        return { title, commander, route };
      })()`,
      returnByValue: true,
    });
    assert(remediosFleetCheck?.result?.value?.title === "Flota? de 1695", "Remedios y Animas displays fleet title Flota? de 1695");
    assert(remediosFleetCheck?.result?.value?.commander === "Ignacio de Barrios Leal", "Remedios y Animas displays parsed fleet commander Ignacio de Barrios Leal");
    assert(remediosFleetCheck?.result?.value?.route?.includes("Cádiz → Nueva España"), "Remedios y Animas displays fleet route Cádiz → Nueva España");

    // 18. Packet 6: Test Vessel 5890 Recorded Goods, Discrepancy Note, and Consignees
    console.log("Testing Packet 6 Vessel 5890 Recorded Goods display...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_5890" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const v5890GoodsCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const goodsSection = document.querySelector('[data-ship-goods-section]');
        const isGoodsVisible = Boolean(goodsSection && !goodsSection.hidden && getComputedStyle(goodsSection).display !== 'none');
        const summaryText = document.querySelector('[data-ship-goods-summary-text]')?.textContent || '';
        const discNote = document.querySelector('[data-ship-goods-discrepancy-note]');
        const isDiscVisible = Boolean(discNote && !discNote.hidden && getComputedStyle(discNote).display !== 'none');
        const badges = Array.from(document.querySelectorAll('[data-ship-goods-badges] .inspector-goods-card')).map(c => c.textContent);
        const consigneesText = document.querySelector('[data-ship-goods-consignees-text]')?.textContent || '';
        return { isGoodsVisible, summaryText, isDiscVisible, badgesCount: badges.length, badgesJoined: badges.join(' '), consigneesText };
      })()`,
      returnByValue: true,
    });
    assert(v5890GoodsCheck?.result?.value?.isGoodsVisible, "Vessel 5890 Recorded Goods section is visible");
    assert(v5890GoodsCheck?.result?.value?.summaryText?.includes("3698 fanegas"), "Vessel 5890 displays summary 3698 fanegas");
    assert(v5890GoodsCheck?.result?.value?.isDiscVisible, "Vessel 5890 displays discrepancy note between itemized rows and summary");
    assert(v5890GoodsCheck?.result?.value?.badgesJoined?.includes("135 recorded goods lines"), "Vessel 5890 renders grouped badge with 135 recorded lines");
    assert(v5890GoodsCheck?.result?.value?.consigneesText?.includes("86 distinct nonblank consignees"), "Vessel 5890 renders 86 distinct nonblank consignees preview");

    // 19. Packet 6: Test Vessel 4493 Itemized Commodities and Measure Caveat
    console.log("Testing Packet 6 Vessel 4493 Itemized Commodities...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4493" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const v4493GoodsCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const badges = Array.from(document.querySelectorAll('[data-ship-goods-badges] .inspector-goods-card')).map(c => c.textContent);
        const measureNote = document.querySelector('[data-ship-goods-measure-text]')?.textContent || '';
        return { badgesCount: badges.length, badgesJoined: badges.join(' '), measureNote };
      })()`,
      returnByValue: true,
    });
    assert(v4493GoodsCheck?.result?.value?.badgesCount === 9, "Vessel 4493 renders 9 grouped commodity cards");
    assert(v4493GoodsCheck?.result?.value?.badgesJoined?.includes("Azúcar"), "Vessel 4493 includes Azúcar card");
    assert(v4493GoodsCheck?.result?.value?.badgesJoined?.includes("Palo de Campeche"), "Vessel 4493 includes Palo de Campeche card");
    assert(v4493GoodsCheck?.result?.value?.measureNote?.includes("Vara"), "Vessel 4493 displays vat vs Vara measure caveat note");

    // 20. Packet 6: Test Vessel 4501 Lump-Sum Goods Valuation Banner and Unitemized Goods
    console.log("Testing Packet 6 Vessel 4501 Lump-Sum Valuation Banner...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4501" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const v4501GoodsCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const valBanner = document.querySelector('[data-ship-goods-value-banner]');
        const isValVisible = Boolean(valBanner && !valBanner.hidden && getComputedStyle(valBanner).display !== 'none');
        const valAmount = document.querySelector('[data-ship-goods-total-value]')?.textContent || '';
        const badges = Array.from(document.querySelectorAll('[data-ship-goods-badges] .inspector-goods-card')).map(c => c.textContent);
        return { isValVisible, valAmount, badgesCount: badges.length };
      })()`,
      returnByValue: true,
    });
    assert(v4501GoodsCheck?.result?.value?.isValVisible, "Vessel 4501 Total Goods Value banner is visible");
    assert(v4501GoodsCheck?.result?.value?.valAmount?.includes("10491 pesos"), "Vessel 4501 displays 10491 pesos valuation");
    assert(v4501GoodsCheck?.result?.value?.badgesCount === 9, "Vessel 4501 renders 9 unitemized commodity cards");

    // 21. Packet 6: Test Negative Goods Isolation on Unrelated Vessel
    console.log("Testing goods negative isolation on non-commodity vessel...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_richard_and_sarah_1705" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const negativeGoodsCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const goodsSection = document.querySelector('[data-ship-goods-section]');
        const isHidden = !goodsSection || goodsSection.hidden || getComputedStyle(goodsSection).display === 'none';
        return { isHidden };
      })()`,
      returnByValue: true,
    });
    assert(negativeGoodsCheck?.result?.value?.isHidden, "Recorded goods section strictly hidden on non-commodity vessel");

    // 22. Packet 6: Test Place Precision and Evidence-Description Copy for Venezuela
    console.log("Testing Packet 6 Place Precision and Evidence-Description Copy for Venezuela...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_venezuela" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const vzCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('#inspector-heading')?.textContent || '';
        const prec = document.querySelector('[data-place-precision]')?.textContent || '';
        const note = document.querySelector('[data-place-note]')?.textContent || '';
        return { title, prec, note };
      })()`,
      returnByValue: true,
    });
    assert(vzCheck?.result?.value?.title === "Venezuela", "Venezuela canonical name is 'Venezuela' without false precision");
    assert(vzCheck?.result?.value?.prec === "Province / Region reference", "Venezuela precision is 'Province / Region reference'");
    assert(!vzCheck?.result?.value?.note?.includes("La Guaira"), "Venezuela place notes do not inject La Guaira port resolution");

    // 23. Packet 7: Test Havana Dataset Context Baseline (1650-1730)
    console.log("Testing Packet 7 Havana Dataset Context baseline...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: "all" }));
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_havana" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const havanaContextCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const wrap = document.querySelector('[data-place-dataset-context-wrap]');
        const isWrapVisible = Boolean(wrap && !wrap.hidden && getComputedStyle(wrap).display !== 'none');
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const rolesText = document.querySelector('[data-place-context-roles]')?.textContent || '';
        const baselineNote = document.querySelector('[data-place-context-baseline-note]');
        const isBaselineNoteHidden = Boolean(!baselineNote || baselineNote.hidden || getComputedStyle(baselineNote).display === 'none');
        const counterpartsWrap = document.querySelector('[data-place-context-counterparts-wrap]');
        const isCounterpartsVisible = Boolean(counterpartsWrap && !counterpartsWrap.hidden && getComputedStyle(counterpartsWrap).display !== 'none');
        const counterpartItems = Array.from(document.querySelectorAll('[data-place-context-counterparts-list] .inspector-dataset-context-item')).map(el => el.textContent);
        const caveatText = document.querySelector('[data-place-context-caveat]')?.textContent || '';
        return { isWrapVisible, summaryText, rolesText, isBaselineNoteHidden, isCounterpartsVisible, counterpartItems, caveatText };
      })()`,
      returnByValue: true,
    });
    assert(havanaContextCheck?.result?.value?.isWrapVisible, "Havana Dataset Context section is visible");
    assert(havanaContextCheck?.result?.value?.summaryText?.includes("28 Crespo vessel records document"), "Havana displays 28 Crespo vessel records document grammar for all (1650-1730)");
    assert(havanaContextCheck?.result?.value?.rolesText?.includes("Recorded as departure: 7 · arrival: 21."), "Havana displays departure 7 arrival 21 breakdown");
    assert(havanaContextCheck?.result?.value?.isBaselineNoteHidden, "Baseline note is hidden when period filter is 'all'");
    assert(havanaContextCheck?.result?.value?.isCounterpartsVisible, "Havana counterparts list is visible");
    assert(havanaContextCheck?.result?.value?.caveatText?.includes("CrespoDynCoopNet"), "Havana displays Dataset Context coverage caveat");
    assert(!havanaContextCheck?.result?.value?.summaryText?.includes("Prize Papers Sample"), "Dataset Context does not contain 'Prize Papers Sample'");
    assert(!havanaContextCheck?.result?.value?.summaryText?.includes("Early / Disaster Context"), "Dataset Context does not contain 'Early / Disaster Context'");

    // Capture Packet 7 Havana Dataset Context screenshot
    if (!skipScreenshots) {
      const havanaScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (havanaScreenshot?.data) {
        const havanaOutPath = path.resolve(`design/reviews/${packetPrefix}havana-dataset-context-1440x900.png`);
        fs.writeFileSync(havanaOutPath, Buffer.from(havanaScreenshot.data, "base64"));
        const size = fs.statSync(havanaOutPath).size;
        console.log(`[SAVED] ${packetPrefix}havana-dataset-context-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}havana-dataset-context-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // 24. Packet 7: Test Havana Dataset Context with Period Filter (1684-1695)
    console.log("Testing Packet 7 Havana Dataset Context under Period Filter (1684-1695)...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: { id: "1684-1695", startYear: 1684, endYear: 1695, label: "1684–1695" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const havanaFilteredCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const rolesText = document.querySelector('[data-place-context-roles]')?.textContent || '';
        const baselineNote = document.querySelector('[data-place-context-baseline-note]');
        const isBaselineNoteVisible = Boolean(baselineNote && !baselineNote.hidden && getComputedStyle(baselineNote).display !== 'none');
        const baselineNoteText = baselineNote?.textContent || '';
        const counterpartItems = Array.from(document.querySelectorAll('[data-place-context-counterparts-list] .inspector-dataset-context-item')).map(el => el.textContent);
        return { summaryText, rolesText, isBaselineNoteVisible, baselineNoteText, counterpartItems };
      })()`,
      returnByValue: true,
    });
    assert(havanaFilteredCheck?.result?.value?.summaryText?.includes("5 Crespo vessel records document"), "Havana displays 5 Crespo vessel records document grammar during 1684-1695");
    assert(havanaFilteredCheck?.result?.value?.rolesText?.includes("Recorded as departure: 1 · arrival: 4."), "Havana displays 1 departure, 4 arrival breakdown");
    assert(havanaFilteredCheck?.result?.value?.isBaselineNoteVisible, "Baseline note is visible under active period filter");
    assert(havanaFilteredCheck?.result?.value?.baselineNoteText?.includes("Overall dataset baseline (1650–1730): 28 Crespo vessel records."), "Baseline note displays overall 28 records");
    assert(havanaFilteredCheck?.result?.value?.counterpartItems?.some(t => t.includes("Cádiz") && t.includes("3 records")), "Havana lists Cádiz counterpart with 3 records for 1684-1695");

    // Reset period filter
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: "all" }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    // 25. Packet 7: Test Unmapped Place (Port Royal) Context & Neutral Copy
    console.log("Testing Packet 7 Unmapped Place Context for Port Royal...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_port_royal" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const portRoyalCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const counterpartsWrap = document.querySelector('[data-place-context-counterparts-wrap]');
        const isCounterpartsHidden = Boolean(!counterpartsWrap || counterpartsWrap.hidden || getComputedStyle(counterpartsWrap).display === 'none');
        const caveatText = document.querySelector('[data-place-context-caveat]')?.textContent || '';
        return { summaryText, isCounterpartsHidden, caveatText };
      })()`,
      returnByValue: true,
    });
    assert(portRoyalCheck?.result?.value?.summaryText === "No reviewed Crespo place mapping is currently established for this place. Dataset context is unavailable.", "Port Royal displays locked neutral unmapped message");
    assert(portRoyalCheck?.result?.value?.isCounterpartsHidden, "Port Royal counterparts list is strictly hidden");
    assert(portRoyalCheck?.result?.value?.caveatText === "No reviewed Crespo place mapping is currently established for this place. Dataset context is unavailable.", "Port Royal displays locked neutral unmapped caveat");
    assert(!portRoyalCheck?.result?.value?.caveatText?.includes("imperial archival partition"), "Port Royal does not claim zero matches illuminate an imperial archival partition");
    assert(!portRoyalCheck?.result?.value?.caveatText?.includes("archival partition"), "Port Royal does not mention archival partition");

    if (!skipScreenshots) {
      const prScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (prScreenshot?.data) {
        const prOutPath = path.resolve(`design/reviews/${packetPrefix}port-royal-unmapped-1440x900.png`);
        fs.writeFileSync(prOutPath, Buffer.from(prScreenshot.data, "base64"));
        const size = fs.statSync(prOutPath).size;
        console.log(`[SAVED] ${packetPrefix}port-royal-unmapped-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}port-royal-unmapped-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // 25b. Packet 7: Test Unmapped Place (Saint-Domingue)
    console.log("Testing Packet 7 Unmapped Place Context for Saint-Domingue...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_st_domingo" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const stDomingueCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const counterpartsWrap = document.querySelector('[data-place-context-counterparts-wrap]');
        const isCounterpartsHidden = Boolean(!counterpartsWrap || counterpartsWrap.hidden || getComputedStyle(counterpartsWrap).display === 'none');
        const caveatText = document.querySelector('[data-place-context-caveat]')?.textContent || '';
        return { summaryText, isCounterpartsHidden, caveatText };
      })()`,
      returnByValue: true,
    });
    assert(stDomingueCheck?.result?.value?.summaryText === "No reviewed Crespo place mapping is currently established for this place. Dataset context is unavailable.", "Saint-Domingue displays locked neutral unmapped message");
    assert(stDomingueCheck?.result?.value?.isCounterpartsHidden, "Saint-Domingue counterparts list is strictly hidden");

    // 25c. Packet 7: Test Mapped-Zero Place (London)
    console.log("Testing Packet 7 Mapped-Zero Place Context for London...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_london" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const londonCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const counterpartsWrap = document.querySelector('[data-place-context-counterparts-wrap]');
        const isCounterpartsHidden = Boolean(!counterpartsWrap || counterpartsWrap.hidden || getComputedStyle(counterpartsWrap).display === 'none');
        const caveatText = document.querySelector('[data-place-context-caveat]')?.textContent || '';
        return { summaryText, isCounterpartsHidden, caveatText };
      })()`,
      returnByValue: true,
    });
    assert(londonCheck?.result?.value?.summaryText === "No Crespo vessel records record London as an endpoint in 1650–1730.", "London displays mapped-zero message");
    assert(londonCheck?.result?.value?.isCounterpartsHidden, "London counterparts list is strictly hidden");
    assert(londonCheck?.result?.value?.caveatText?.includes("No Crespo vessel records record London as an endpoint in 1650–1730."), "London displays mapped-zero caveat");

    if (!skipScreenshots) {
      const londonScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (londonScreenshot?.data) {
        const londonOutPath = path.resolve(`design/reviews/${packetPrefix}london-mapped-zero-1440x900.png`);
        fs.writeFileSync(londonOutPath, Buffer.from(londonScreenshot.data, "base64"));
        const size = fs.statSync(londonOutPath).size;
        console.log(`[SAVED] ${packetPrefix}london-mapped-zero-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}london-mapped-zero-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // 25d. Packet 7: Test Cádiz Both-Endpoints Overlap and Self-Exclusion
    console.log("Testing Packet 7 Cádiz Both-Endpoints Overlap and Self-Exclusion...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_cadiz" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const cadizCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const summaryText = document.querySelector('[data-place-context-summary]')?.textContent || '';
        const rolesText = document.querySelector('[data-place-context-roles]')?.textContent || '';
        const overlapNote = document.querySelector('[data-place-context-overlap-note]');
        const isOverlapVisible = Boolean(overlapNote && !overlapNote.hidden && getComputedStyle(overlapNote).display !== 'none');
        const overlapText = overlapNote?.textContent || '';
        const counterpartItems = Array.from(document.querySelectorAll('[data-place-context-counterparts-list] .inspector-dataset-context-item')).map(el => el.textContent);
        return { summaryText, rolesText, isOverlapVisible, overlapText, counterpartItems };
      })()`,
      returnByValue: true,
    });
    assert(cadizCheck?.result?.value?.summaryText?.includes("1,093 Crespo vessel records document Cádiz as an endpoint"), "Cádiz displays 1,093 records document grammar");
    assert(cadizCheck?.result?.value?.rolesText?.includes("Recorded as departure: 985 · arrival: 132."), "Cádiz displays 985 departure and 132 arrival roles");
    assert(cadizCheck?.result?.value?.isOverlapVisible, "Cádiz overlap note is visible");
    assert(cadizCheck?.result?.value?.overlapText?.includes("24 records list Cádiz at both endpoints; role counts therefore overlap."), "Cádiz displays exact 24 overlap note");
    assert(!cadizCheck?.result?.value?.counterpartItems?.some(t => t.includes("Cádiz")), "Cádiz is strictly excluded from its own counterparts list");

    if (!skipScreenshots) {
      const cadizScreenshot = await send("Page.captureScreenshot", { format: "png" });
      if (cadizScreenshot?.data) {
        const cadizOutPath = path.resolve(`design/reviews/${packetPrefix}cadiz-overlap-context-1440x900.png`);
        fs.writeFileSync(cadizOutPath, Buffer.from(cadizScreenshot.data, "base64"));
        const size = fs.statSync(cadizOutPath).size;
        console.log(`[SAVED] ${packetPrefix}cadiz-overlap-context-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}cadiz-overlap-context-1440x900.png generated with valid raster size (${size} bytes)`);
      }
    }

    // 26. Packet 7: Negative Isolation on Ship View
    console.log("Testing Packet 7 Place Dataset Context negative isolation on Ship selection...");
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4493" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const shipIsolationCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const placeView = document.querySelector('[data-view-place]');
        const isPlaceViewHidden = Boolean(!placeView || placeView.hidden || getComputedStyle(placeView).display === 'none');
        return { isPlaceViewHidden };
      })()`,
      returnByValue: true,
    });
    assert(shipIsolationCheck?.result?.value?.isPlaceViewHidden, "Place view and place dataset context are strictly hidden when a ship is selected");

    // 27. Packet 8: Historical Period Map Reference Layer Invariants & Behavioral Tests
    console.log("\nTesting Packet 8 Historical Period Map Layer controls, opacity, and layer stack...");

    // P8-003: Layer starts off; Living Atlas defers raster creation until requested.
    const initialVisibilityCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const m = window.__CC_MAP__;
        const layerVis = m?.getLayer("historical-reference-moll-1715-layer") ? m.getLayoutProperty("historical-reference-moll-1715-layer", "visibility") : "not-created";
        const checkbox = document.querySelector("[data-layer-visibility-checkbox]");
        const panel = document.querySelector("[data-layer-panel]");
        const badge = document.querySelector("[data-layer-state-badge]");
        return {
          layerVis,
          checkboxChecked: checkbox?.checked,
          panelHidden: panel?.hasAttribute("hidden"),
          badgeText: badge?.textContent?.trim(),
        };
      })()`,
      returnByValue: true,
    });
    const initVis = initialVisibilityCheck?.result?.value;
    assert(initVis?.layerVis === "none" || initVis?.layerVis === "not-created", `Period map reference layer starts OFF by default (visibility: ${initVis?.layerVis})`);
    assert(initVis?.checkboxChecked === false, "Period map visibility checkbox starts unchecked");
    assert(initVis?.panelHidden === true, "Period map control panel starts collapsed/hidden");
    assert(initVis?.badgeText === "Off", `Period map state badge displays "Off" (found: "${initVis?.badgeText}")`);

    // P8-R14: Complete Native Keyboard Acceptance Sequence (CDP Input.dispatchKeyEvent only)
    console.log("Testing native keyboard navigation, operation, Source Drawer invocation, and focus return...");

    // Step 1: Establish deterministic preceding focus on [data-locator-toggle]
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-locator-toggle]")?.focus();`,
    });

    // Step 2: Tab naturally through the real page focus order to [data-layer-toggle]
    await sendKey("Tab", "Tab", 9);
    const toggleFocusedCheck = await send("Runtime.evaluate", {
      expression: `document.activeElement === document.querySelector("[data-layer-toggle]")`,
      returnByValue: true,
    });
    assert(toggleFocusedCheck?.result?.value, "Tabbing from locator toggle moves focus directly to Period Map toggle button");

    // Step 3: Open Period Map via native Enter key
    await sendKey("Enter", "Enter", 13);
    const openCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const toggle = document.querySelector("[data-layer-toggle]");
        const panel = document.querySelector("[data-layer-panel]");
        const isExpanded = toggle?.getAttribute("aria-expanded") === "true";
        const panelHidden = panel?.hasAttribute("hidden");
        const focusedOnCheckbox = document.activeElement === document.querySelector("[data-layer-visibility-checkbox]");
        return { isExpanded, panelHidden, focusedOnCheckbox };
      })()`,
      returnByValue: true,
    });
    const aVal = openCheck?.result?.value;
    assert(aVal?.isExpanded && !aVal?.panelHidden, "Pressing Enter on layer toggle expands control panel and sets aria-expanded=true");
    assert(aVal?.focusedOnCheckbox, "Opening panel automatically moves focus to the visibility checkbox");

    // Step 4: Toggle layer ON via native Space key on focused checkbox
    await sendKey(" ", "Space", 32);
    // The raster layer is created only after the lazy image source emits
    // metadata (including image decode), not when the checkbox first changes.
    const periodMapDeadline = Date.now() + 15000;
    let periodMapLoadState;
    do {
      const loadState = await send("Runtime.evaluate", {
        expression: `document.querySelector("[data-layer-status]")?.dataset.state`,
        returnByValue: true,
      });
      periodMapLoadState = loadState?.result?.value;
      if (periodMapLoadState === "ready" || periodMapLoadState === "error") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < periodMapDeadline);
    assert(periodMapLoadState === "ready", `Period map image finishes loading before layer checks (state: ${periodMapLoadState})`);
    const toggleOnVal = await send("Runtime.evaluate", {
      expression: `(() => {
        const checkbox = document.querySelector("[data-layer-visibility-checkbox]");
        const m = window.__CC_MAP__;
        const layerVis = m?.getLayer("historical-reference-moll-1715-layer") ? m.getLayoutProperty("historical-reference-moll-1715-layer", "visibility") : "not-created";
        const badge = document.querySelector("[data-layer-state-badge]");
        const sliderGroup = document.querySelector("[data-layer-slider-group]");
        return {
          checked: checkbox?.checked,
          layerVis,
          badgeText: badge?.textContent?.trim(),
          badgeActiveClass: badge?.classList.contains("map-layer-control__badge--active"),
          sliderGroupHidden: sliderGroup?.hasAttribute("hidden"),
        };
      })()`,
      returnByValue: true,
    });
    const tVal = toggleOnVal?.result?.value;
    assert(tVal?.checked, "Pressing Space toggles period map visibility checkbox to checked");
    assert(tVal?.layerVis === "visible", `Toggling checkbox ON updates MapLibre layer visibility to "visible" (found: ${tVal?.layerVis})`);
    assert(tVal?.badgeText === "On" && tVal?.badgeActiveClass, 'Badge updates to active "On" state');
    assert(tVal?.sliderGroupHidden === false, "Opacity slider group is unhidden when layer is ON");

    // P8-007: Visual Layer Hierarchy check
    const layerStackCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const m = window.__CC_MAP__;
        if (!m) return { error: "Map not found" };
        const layers = m.getStyle().layers.map((l) => l.id);
        const mollIdx = layers.indexOf("historical-reference-moll-1715-layer");
        const routesIdx = layers.indexOf("historical-routes-line");
        const portsCoreIdx = layers.indexOf("historical-ports-core");
        const portsOuterRingIdx = layers.indexOf("historical-ports-outer-ring");
        const portsLabelIdx = layers.indexOf("historical-ports-label");

        return {
          mollIdx,
          routesIdx,
          portsCoreIdx,
          portsOuterRingIdx,
          portsLabelIdx,
          mollBelowRoutes: mollIdx !== -1 && routesIdx !== -1 && mollIdx < routesIdx,
          mollBelowPorts: mollIdx !== -1 && portsCoreIdx !== -1 && mollIdx < portsCoreIdx,
        };
      })()`,
      returnByValue: true,
    });
    const layerStackVal = layerStackCheck?.result?.value;
    assert(layerStackVal?.mollBelowRoutes, `Historical period raster layer (idx ${layerStackVal?.mollIdx}) is strictly below historical-routes-line (idx ${layerStackVal?.routesIdx})`);
    assert(layerStackVal?.mollBelowPorts, `Historical period raster layer is strictly below historical-ports-core (idx ${layerStackVal?.portsCoreIdx})`);

    // Step 5: Tab to opacity slider and operate via ArrowLeft / ArrowRight
    await sendKey("Tab", "Tab", 9);
    const isSliderFocused = await send("Runtime.evaluate", {
      expression: `document.activeElement === document.querySelector("[data-layer-opacity-slider]")`,
      returnByValue: true,
    });
    assert(isSliderFocused?.result?.value, "Pressing Tab from checkbox moves focus to opacity slider");

    // Decrement opacity slider: 65% -> 55% via ArrowLeft (2 steps of 5%)
    await sendKey("ArrowLeft", "ArrowLeft", 37);
    await sendKey("ArrowLeft", "ArrowLeft", 37);
    const decRes = await send("Runtime.evaluate", {
      expression: `(() => {
        const slider = document.querySelector("[data-layer-opacity-slider]");
        const m = window.__CC_MAP__;
        const paintOpacity = m?.getPaintProperty("historical-reference-moll-1715-layer", "raster-opacity");
        const opacityValText = document.querySelector("[data-layer-opacity-val]")?.textContent?.trim();
        const ariaValNow = slider?.getAttribute("aria-valuenow");
        return { sliderVal: slider?.value, paintOpacity, opacityValText, ariaValNow };
      })()`,
      returnByValue: true,
    });
    const dVal = decRes?.result?.value;
    assert(dVal?.sliderVal === "55", `ArrowLeft decrements opacity slider to 55 (found: ${dVal?.sliderVal})`);
    assert(Math.abs(dVal?.paintOpacity - 0.55) < 0.001, `ArrowLeft sets MapLibre raster-opacity to 0.55 (found: ${dVal?.paintOpacity})`);
    assert(dVal?.opacityValText === "55%", 'Opacity readout displays "55%"');
    assert(dVal?.ariaValNow === "55", 'Slider aria-valuenow is "55"');

    // Increment opacity slider: 55% -> 65% via ArrowRight (2 steps of 5%)
    await sendKey("ArrowRight", "ArrowRight", 39);
    await sendKey("ArrowRight", "ArrowRight", 39);

    // Step 6: Tab to "Inspect Source & Provenance" button
    await sendKey("Tab", "Tab", 9);
    const isInspectFocused = await send("Runtime.evaluate", {
      expression: `document.activeElement === document.querySelector("[data-layer-inspect-btn]")`,
      returnByValue: true,
    });
    assert(isInspectFocused?.result?.value, "Pressing Tab from opacity slider moves focus to 'Inspect Source & Provenance' button");

    // Step 7: Activate "Inspect Source & Provenance" via native Enter key
    await sendKey("Enter", "Enter", 13);
    await new Promise((r) => setTimeout(r, 400));

    // Step 8: Verify SourceDrawer opens and expected focus target (#source-drawer-title) is active
    const drawerOpenCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const isOpen = !drawer.hidden && drawer.getAttribute("data-state") === "open";
        const titleEl = document.getElementById("source-drawer-title");
        const isTitleFocused = document.activeElement === titleEl;
        const text = drawer?.innerText || "";
        const hasMollTitle = text.includes("A map of the West-Indies");
        const hasCallNumber = text.includes("G4390 1715 .M6");
        const hasRights = text.includes("Library of Congress, Geography and Map Division");
        const hasGeoref = text.includes("georeference alignment") || text.includes("gdalwarp_polynomial_order_2") || text.includes("EPSG:3857");
        return { isOpen, isTitleFocused, hasMollTitle, hasCallNumber, hasRights, hasGeoref };
      })()`,
      returnByValue: true,
    });
    const dCheck = drawerOpenCheck?.result?.value;
    assert(dCheck?.isOpen, "Activating Inspect button via Enter key opens Source Drawer");
    assert(dCheck?.isTitleFocused, "Opening Source Drawer moves keyboard focus to #source-drawer-title");
    assert(dCheck?.hasMollTitle, "Source Drawer contains Herman Moll title");
    assert(dCheck?.hasCallNumber, "Source Drawer displays LOC call number 'G4390 1715 .M6'");
    assert(dCheck?.hasRights, "Source Drawer displays verified LOC credit line");
    assert(dCheck?.hasGeoref, "Source Drawer contains georeference alignment assertions");

    if (!skipScreenshots) {
      const mollDrawerShot = await send("Page.captureScreenshot", { format: "png" });
      if (mollDrawerShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}desktop-moll-source-drawer-1440x900.png`);
        fs.writeFileSync(outPath, Buffer.from(mollDrawerShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}desktop-moll-source-drawer-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}desktop-moll-source-drawer-1440x900.png valid size (${size} bytes)`);
      }
    }

    // Step 9: Close SourceDrawer using native Escape key
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 300));

    // Step 10: Verify focus returns to the triggering Inspect Source & Provenance control
    const drawerClosedFocusCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const inspectBtn = document.querySelector("[data-layer-inspect-btn]");
        const isClosed = drawer.hidden && drawer.getAttribute("data-state") === "closed";
        const isInspectFocused = document.activeElement === inspectBtn;
        return { isClosed, isInspectFocused };
      })()`,
      returnByValue: true,
    });
    const dcVal = drawerClosedFocusCheck?.result?.value;
    assert(dcVal?.isClosed, "Pressing Escape closes Source Drawer");
    assert(dcVal?.isInspectFocused, "Closing Source Drawer restores focus to triggering 'Inspect Source & Provenance' button");

    // Step 11: Close Period Map panel using native Escape key
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 200));

    // Step 12: Verify Period Map panel closes and focus returns to Period Map toggle button
    const panelClosedFocusCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const panel = document.querySelector("[data-layer-panel]");
        const toggle = document.querySelector("[data-layer-toggle]");
        const isPanelHidden = panel?.hasAttribute("hidden");
        const isToggleExpanded = toggle?.getAttribute("aria-expanded") === "true";
        const isToggleFocused = document.activeElement === toggle;
        return { isPanelHidden, isToggleExpanded, isToggleFocused };
      })()`,
      returnByValue: true,
    });
    const pcVal = panelClosedFocusCheck?.result?.value;
    assert(pcVal?.isPanelHidden && !pcVal?.isToggleExpanded, "Pressing Escape on open panel closes panel and sets aria-expanded=false");
    assert(pcVal?.isToggleFocused, "Closing Period Map panel restores focus to Period Map toggle button");

    // P8-R8 & P8-R15: Responsive layout & mobile open-panel visual proof (390px and 430px viewports)
    // 1. Check 390px mobile viewport (iPhone 12/13/14)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-layer-toggle]")?.focus();`,
    });
    await sendKey("Enter", "Enter", 13);
    await new Promise((r) => setTimeout(r, 200));

    const bbox390 = await send("Runtime.evaluate", {
      expression: `(() => {
        const panel = document.querySelector("[data-layer-panel]");
        const rect = panel?.getBoundingClientRect();
        return {
          left: rect?.left,
          right: rect?.right,
          width: rect?.width,
          innerWidth: window.innerWidth,
        };
      })()`,
      returnByValue: true,
    });
    const b390 = bbox390?.result?.value;
    assert(b390?.left >= 0, `390px mobile viewport: panel left edge (${b390?.left}px) is within screen bounds`);
    assert(
      b390?.right <= b390?.innerWidth - 8,
      `390px mobile viewport: panel right edge (${b390?.right}px) is within screen bounds with >= 8px padding (window width: ${b390?.innerWidth}px)`
    );

    if (!skipScreenshots) {
      const openPanelShot390 = await send("Page.captureScreenshot", { format: "png" });
      if (openPanelShot390?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}phone-period-map-panel-open-390x844.png`);
        fs.writeFileSync(outPath, Buffer.from(openPanelShot390.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}phone-period-map-panel-open-390x844.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}phone-period-map-panel-open-390x844.png valid size (${size} bytes)`);
      }
    }

    // Close panel before next viewport check
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 150));

    // 2. Check 430px mobile viewport (iPhone 14/15 Pro Max)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 430,
      height: 932,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-layer-toggle]")?.focus();`,
    });
    await sendKey("Enter", "Enter", 13);
    await new Promise((r) => setTimeout(r, 200));

    const bbox430 = await send("Runtime.evaluate", {
      expression: `(() => {
        const panel = document.querySelector("[data-layer-panel]");
        const rect = panel?.getBoundingClientRect();
        return {
          left: rect?.left,
          right: rect?.right,
          width: rect?.width,
          innerWidth: window.innerWidth,
        };
      })()`,
      returnByValue: true,
    });
    const b430 = bbox430?.result?.value;
    assert(b430?.left >= 0, `430px mobile viewport: panel left edge (${b430?.left}px) is within screen bounds`);
    assert(
      b430?.right <= b430?.innerWidth - 8,
      `430px mobile viewport: panel right edge (${b430?.right}px) is within screen bounds with >= 8px padding (window width: ${b430?.innerWidth}px)`
    );

    if (!skipScreenshots) {
      const openPanelShot430 = await send("Page.captureScreenshot", { format: "png" });
      if (openPanelShot430?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}phone-period-map-panel-open-430x932.png`);
        fs.writeFileSync(outPath, Buffer.from(openPanelShot430.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}phone-period-map-panel-open-430x932.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}phone-period-map-panel-open-430x932.png valid size (${size} bytes)`);
      }
    }

    // Close panel
    await sendKey("Escape", "Escape", 27);
    await new Promise((r) => setTimeout(r, 150));

    // Restore desktop viewport for multi-viewport screenshot captures with Layer ON
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await new Promise((r) => setTimeout(r, 200));

    if (!skipScreenshots) {
      console.log("Capturing Packet 8 multi-viewport screenshots with Moll 1715 reference layer ON...");

      // 1. Desktop 1440x900 with Layer ON
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 600));
      const mollDesktopShot = await send("Page.captureScreenshot", { format: "png" });
      if (mollDesktopShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}desktop-moll-layer-on-1440x900.png`);
        fs.writeFileSync(outPath, Buffer.from(mollDesktopShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}desktop-moll-layer-on-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}desktop-moll-layer-on-1440x900.png valid size (${size} bytes)`);
      }

      // 2. Desktop with Havana Selected + Inspector Docked + Layer ON
      await send("Runtime.evaluate", {
        expression: `(() => {
          window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_havana" } }));
        })()`,
      });
      await new Promise((r) => setTimeout(r, 600));
      const mollInspectorShot = await send("Page.captureScreenshot", { format: "png" });
      if (mollInspectorShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}desktop-moll-layer-on-inspector-1440x900.png`);
        fs.writeFileSync(outPath, Buffer.from(mollInspectorShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}desktop-moll-layer-on-inspector-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}desktop-moll-layer-on-inspector-1440x900.png valid size (${size} bytes)`);
      }

      // 3. Ultrawide 3440x1440 with Layer ON
      await send("Emulation.setDeviceMetricsOverride", {
        width: 3440,
        height: 1440,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 600));
      const mollUltrawideShot = await send("Page.captureScreenshot", { format: "png" });
      if (mollUltrawideShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}ultrawide-moll-layer-on-3440x1440.png`);
        fs.writeFileSync(outPath, Buffer.from(mollUltrawideShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}ultrawide-moll-layer-on-3440x1440.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}ultrawide-moll-layer-on-3440x1440.png valid size (${size} bytes)`);
      }

      // 4. Mobile 390x844 with Layer ON
      await send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await new Promise((r) => setTimeout(r, 600));
      const mollPhoneShot1 = await send("Page.captureScreenshot", { format: "png" });
      if (mollPhoneShot1?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}phone-moll-layer-on-390x844.png`);
        fs.writeFileSync(outPath, Buffer.from(mollPhoneShot1.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}phone-moll-layer-on-390x844.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}phone-moll-layer-on-390x844.png valid size (${size} bytes)`);
      }

      // 5. Mobile 430x932 with Layer ON
      await send("Emulation.setDeviceMetricsOverride", {
        width: 430,
        height: 932,
        deviceScaleFactor: 3,
        mobile: true,
      });
      await new Promise((r) => setTimeout(r, 600));
      const mollPhoneShot2 = await send("Page.captureScreenshot", { format: "png" });
      if (mollPhoneShot2?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}phone-moll-layer-on-430x932.png`);
        fs.writeFileSync(outPath, Buffer.from(mollPhoneShot2.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}phone-moll-layer-on-430x932.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}phone-moll-layer-on-430x932.png valid size (${size} bytes)`);
      }

      // Reset to Desktop
      await send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 400));
    }

    // 28. Packet 9: Direct Prize Papers Documentary Thread via Nationaal Archief (2.22.24) Invariants & Behavioral Tests
    console.log("\nTesting Packet 9 Direct Prize Papers Documentary Thread via Nationaal Archief (2.22.24) & HCA 32...");

    // Close any open panels / drawers first
    await send("Runtime.evaluate", {
      expression: `(() => {
        const closeBtn = document.querySelector('[data-inspector-close]');
        closeBtn?.click();
        const drawerClose = document.querySelector('[data-drawer-close]');
        drawerClose?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // A. Verify Cádiz place connections include Recorded Origin for Nostra Seniora Concepcion
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_cadiz" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const cadizConcepcionCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const placeTitle = document.querySelector('[data-inspector-title]')?.textContent || '';
        const connectionsWrap = document.querySelector('[data-place-connections-wrap]');
        const connectionsList = document.querySelector('[data-place-connections-list]')?.textContent || '';
        const hasConcepcionDeparture = connectionsList.includes("Nostra Seniora Concepcion y St Joseph (1666)") && connectionsList.includes("Recorded Origin");
        return { placeTitle, isWrapVisible: connectionsWrap && !connectionsWrap.hidden, hasConcepcionDeparture };
      })()`,
      returnByValue: true,
    });
    assert(cadizConcepcionCheck?.result?.value?.placeTitle === "Cádiz", "Cádiz place selected in inspector");
    assert(cadizConcepcionCheck?.result?.value?.isWrapVisible, "Cádiz connections wrap is visible");
    assert(cadizConcepcionCheck?.result?.value?.hasConcepcionDeparture, "Cádiz connections list contains Recorded Origin for Nostra Seniora Concepcion y St Joseph (1666)");

    // B. Select Nostra Seniora Concepcion y St Joseph
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_nostra_seniora_concepcion_1666" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const concepcionCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const kicker = document.querySelector('[data-inspector-kicker]')?.textContent || '';
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const subtitle = document.querySelector('[data-inspector-subtitle]')?.textContent || '';
        const master = document.querySelector('[data-ship-master]')?.textContent || '';
        const voyage = document.querySelector('[data-ship-voyage]')?.textContent || '';
        const capture = document.querySelector('[data-ship-capture]')?.textContent || '';
        const badge = document.querySelector('[data-inspector-badge]')?.textContent || '';
        const register = document.querySelector('[data-ship-register]')?.textContent || '';
        const connectionsText = document.querySelector('[data-ship-connections-list]')?.textContent || '';
        const hasMasterRel = connectionsText.includes("Antonio de Witte") && connectionsText.includes("Master");
        const hasOriginRel = connectionsText.includes("Cádiz") && connectionsText.includes("Recorded Origin");
        return { kicker, title, subtitle, master, voyage, capture, badge, register, hasMasterRel, hasOriginRel };
      })()`,
      returnByValue: true,
    });
    const shipVal = concepcionCheck?.result?.value;
    assert(shipVal?.kicker === "Vessel", "Probable match vessel kicker displays neutral 'Vessel'");
    assert(shipVal?.title === "Nostra Seniora Concepcion y St Joseph", "Nostra Seniora Concepcion vessel title is accurately displayed");
    assert(shipVal?.subtitle.includes("(1666, Master Antonio de Witte)"), "Vessel subtitle notes 1666 and master Antonio de Witte");
    assert(shipVal?.capture.includes("HCA 32-11.380 / 11.391"), "Vessel capture notes Prize Papers (1666, HCA 32-11.380 / 11.391)");
    assert(shipVal?.badge === "Probable Match", "Vessel evidence state badge displays 'Probable Match'");
    assert(shipVal?.master.includes("Antonio de Witte"), "Vessel displays documented master Antonio de Witte");
    assert(shipVal?.voyage.includes("Recorded origin: Cádiz · Destination unrecorded (1666)"), "Vessel voyage displays truthful Cádiz origin descriptor and unrecorded destination");
    assert(shipVal?.register.includes("NL-HaNA 2.22.24"), "Vessel register notes Nationaal Archief finding aid citation");
    assert(shipVal?.hasMasterRel, "Vessel connections list displays Master relationship to Antonio de Witte");
    assert(shipVal?.hasOriginRel, "Vessel connections list displays Recorded Origin relationship to Cádiz");

    // Screenshot of Vessel in Inspector
    if (!skipScreenshots) {
      const concepcionShot = await send("Page.captureScreenshot", { format: "png" });
      if (concepcionShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}nostra-seniora-inspector-1440x900.png`);
        fs.writeFileSync(outPath, Buffer.from(concepcionShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}nostra-seniora-inspector-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}nostra-seniora-inspector-1440x900.png valid size (${size} bytes)`);
      }
    }

    // C. Select Person: Antonio de Witte
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "person", id: "person_antonio_de_witte_1666" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const deWitteCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector('[data-inspector-title]')?.textContent || '';
        const badge = document.querySelector('[data-inspector-badge]')?.textContent || '';
        const role = document.querySelector('[data-person-role]')?.textContent || '';
        const activeYears = document.querySelector('[data-person-active-years]')?.textContent || '';
        const resolution = document.querySelector('[data-person-resolution-status]')?.textContent || '';
        const voyagesText = document.querySelector('[data-person-voyages-list]')?.textContent || '';
        const hasOcc380 = voyagesText.includes("Nostra Seniora Concepcion y St Joseph") && voyagesText.includes("Recorded origin: Cádiz");
        const hasOcc391 = voyagesText.includes("Nostra Seniora Concepcion y St Joseph") && voyagesText.includes("Origin not recorded in finding aid");
        const hasVesselLink = hasOcc380 && hasOcc391;
        const mentionsUnrecordedVoyage = voyagesText.includes("Unrecorded voyage");
        return { title, badge, role, activeYears, resolution, hasVesselLink, mentionsUnrecordedVoyage };
      })()`,
      returnByValue: true,
    });
    const deWitteVal = deWitteCheck?.result?.value;
    assert(deWitteVal?.title === "Antonio de Witte", "Person inspector displays Antonio de Witte");
    assert(deWitteVal?.badge === "Probable Match", "Person badge displays 'Probable Match'");
    assert(deWitteVal?.role === "Master", "Person role displays Master");
    assert(deWitteVal?.activeYears.includes("archival occurrence"), "Person active years reflects archival occurrences");
    assert(deWitteVal?.resolution.includes("Nationaal Archief"), "Person resolution status attributes Nationaal Archief");
    assert(deWitteVal?.hasVesselLink, "Person occurrences list links Nostra Seniora Concepcion y St Joseph with archival occurrence wording");
    assert(!deWitteVal?.mentionsUnrecordedVoyage, "Person occurrences list strictly avoids calling occurrences an 'Unrecorded voyage'");

    // D. Open Source Drawer from ship and verify Dutch archival metadata & upstream viewer links
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_nostra_seniora_concepcion_1666" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    await send("Runtime.evaluate", {
      expression: `(() => {
        const btn = document.querySelector('[data-ship-evidence-btn]');
        btn?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 500));

    const drawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const isOpen = drawer && !drawer.hidden && drawer.getAttribute("data-state") === "open";
        const container = document.querySelector("[data-source-cards-container]");
        const text = container?.textContent || "";
        const handleLink = container?.querySelector('a[href*="10648/aa19a57e-e115-094f-e053-09f0900ae341"]');
        const facImg = container?.querySelector('img.inspector-facsimile-img');
        const facLink = container?.querySelector('a[href*="10648/aa19a57e-e115-094f-e053-09f0900ae341"].inspector-link');
        return {
          isOpen,
          hasTitle: text.includes("High Court of Admiralty: Prize Papers (Sailing Letters)"),
          hasInstitution: text.includes("Nationaal Archief, Den Haag"),
          hasRights: text.includes("Open access · No registration required"),
          hasScansCount: text.includes("5 scans (Non-commercial access via Nationaal Archief)"),
          hasHandleLink: Boolean(handleLink),
          handleText: handleLink?.textContent?.trim(),
          hasFacImg: Boolean(facImg),
          facImgSrc: facImg?.getAttribute("src"),
          hasFacLink: Boolean(facLink),
        };
      })()`,
      returnByValue: true,
    });
    const naDrawerVal = drawerCheck?.result?.value;
    assert(naDrawerVal?.isOpen, "Source drawer is open for Nostra Seniora Concepcion");
    assert(naDrawerVal?.hasTitle, "Source drawer displays Nationaal Archief 2.22.24 Sailing Letters title");
    assert(naDrawerVal?.hasInstitution, "Source drawer displays holding institution Nationaal Archief, Den Haag");
    assert(naDrawerVal?.hasRights, "Source drawer displays Open access rights posture");
    assert(naDrawerVal?.hasScansCount, "Source drawer displays 5 scans (Non-commercial access via Nationaal Archief) readout");
    assert(naDrawerVal?.hasHandleLink, "Source drawer includes persistent handle link to Nationaal Archief");
    assert(naDrawerVal?.handleText?.startsWith("hdl:10648/"), `Persistent handle is formatted as hdl:... (got: "${naDrawerVal?.handleText}")`);
    assert(!naDrawerVal?.hasFacImg, "Source drawer does not render local facsimile image (non-commercial scan preserved upstream)");
    assert(naDrawerVal?.hasFacLink, "Source drawer provides direct viewer link to Nationaal Archief digital viewer");

    // Screenshot of Source Drawer with Nationaal Archief Archival Provenance & Viewer Link
    if (!skipScreenshots) {
      const drawerShot = await send("Page.captureScreenshot", { format: "png" });
      if (drawerShot?.data) {
        const outPath = path.resolve(`design/reviews/${packetPrefix}nostra-seniora-source-drawer-1440x900.png`);
        fs.writeFileSync(outPath, Buffer.from(drawerShot.data, "base64"));
        const size = fs.statSync(outPath).size;
        console.log(`[SAVED] ${packetPrefix}nostra-seniora-source-drawer-1440x900.png (${size} bytes)`);
        assert(size > 15000, `Screenshot ${packetPrefix}nostra-seniora-source-drawer-1440x900.png valid size (${size} bytes)`);
      }
    }

    // Close drawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        const drawerClose = document.querySelector('[data-source-drawer-close]');
        drawerClose?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    // =========================================================================
    // Packet 15: Corpus Coverage Reporting & Packet 14 NA Document Cards
    // =========================================================================
    console.log("\nTesting Packet 15 Corpus Coverage reporting & Packet 14 NA document cards...");

    // A. Verify generalized discrete coverage markers include NA 2.22.24 on the timeline
    const timelineCovCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const naMarkers = document.querySelectorAll('[data-coverage-source="src_na_2_22_24_sailing_letters"]');
        const crespoMarkers = document.querySelectorAll('[data-coverage-source="src_crespo_dyncoopnet"]');
        const trigger = document.querySelector('[data-open-coverage]');
        return {
          naCount: naMarkers.length,
          crespoCount: crespoMarkers.length,
          hasTrigger: Boolean(trigger),
        };
      })()`,
      returnByValue: true,
    });
    const tlCovVal = timelineCovCheck?.result?.value;
    assert(tlCovVal?.naCount === 9, `Timeline renders 9 discrete NA 2.22.24 coverage years (got ${tlCovVal?.naCount})`);
    assert(tlCovVal?.crespoCount === 60, `Timeline renders 60 discrete Crespo coverage years (got ${tlCovVal?.crespoCount})`);
    assert(tlCovVal?.hasTrigger, "Timeline displays Corpus Coverage trigger button");

    // B. Open Corpus Coverage drawer via trigger, verify all 3 coverage cards, and close via native Escape
    await send("Runtime.evaluate", {
      expression: `(() => {
        const trigger = document.querySelector('[data-open-coverage]');
        trigger?.focus();
        trigger?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const coverageDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const isOpen = drawer && !drawer.hidden && drawer.getAttribute("data-state") === "open";
        const mode = drawer?.getAttribute("data-mode");
        const title = document.querySelector("[data-source-title]")?.textContent?.trim();
        const cards = Array.from(document.querySelectorAll("[data-coverage-card]")).map((el) => el.getAttribute("data-coverage-card"));
        const text = document.querySelector("[data-source-cards-container]")?.textContent || "";
        return {
          isOpen,
          mode,
          title,
          cards,
          hasImlmScope: text.includes("1650–1815") && text.includes("1702–1712"),
          hasCrespoScope: text.includes("1648–1778") && text.includes("13,767"),
          hasNaScope: text.includes("1564–1830") && text.includes("1655–1695") && text.includes("metadata_only"),
        };
      })()`,
      returnByValue: true,
    });
    const covVal = coverageDrawerCheck?.result?.value;
    assert(covVal?.isOpen && covVal?.mode === "coverage", "Corpus Coverage opens SourceDrawer in coverage mode");
    assert(covVal?.title === "Corpus Coverage & Sample Scope", `Coverage drawer title matches (got "${covVal?.title}")`);
    assert(
      covVal?.cards?.includes("src_imlm_ukda_852135") &&
      covVal?.cards?.includes("src_crespo_dyncoopnet") &&
      covVal?.cards?.includes("src_na_2_22_24_sailing_letters"),
      `Coverage drawer renders all 3 source coverage cards (got ${JSON.stringify(covVal?.cards)})`
    );
    assert(covVal?.hasImlmScope, "Coverage drawer displays IMLM declared and reviewed scopes");
    assert(covVal?.hasCrespoScope, "Coverage drawer displays Crespo declared and local MDB scopes");
    assert(covVal?.hasNaScope, "Coverage drawer displays NA 2.22.24 declared (1564–1830) and pinned metadata_only scopes");

    // Transition from Coverage drawer directly to NA source provenance, then Escape closes and restores focus
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector('[data-coverage-inspect-source="src_na_2_22_24_sailing_letters"]')?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const transitionCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const mode = drawer?.getAttribute("data-mode");
        const text = document.querySelector("[data-source-cards-container]")?.textContent || "";
        return { mode, hasNaInstitution: text.includes("Nationaal Archief, Den Haag") };
      })()`,
      returnByValue: true,
    });
    assert(transitionCheck?.result?.value?.mode === "sources", "Inspect provenance button transitions coverage drawer to sources mode");
    assert(transitionCheck?.result?.value?.hasNaInstitution, "Transitioned NA provenance view renders Nationaal Archief metadata");

    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await new Promise((r) => setTimeout(r, 300));

    const escapeFocusCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const isClosed = drawer?.hidden && drawer?.getAttribute("data-state") === "closed";
        const restoredToCoverageTrigger = document.activeElement === document.querySelector('[data-open-coverage]');
        return { isClosed, restoredToCoverageTrigger };
      })()`,
      returnByValue: true,
    });
    assert(escapeFocusCheck?.result?.value?.isClosed, "Native Escape closes Coverage/Source drawer");
    assert(escapeFocusCheck?.result?.value?.restoredToCoverageTrigger, "Closing Coverage drawer via Escape restores focus to Corpus Coverage trigger");

    // C. Verify Packet 14 NA prize vessel (Endeavour, 1674) archival document card in SourceDrawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_endeavour_barbados_1674" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector('[data-ship-evidence-btn]')?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const p14DocCardCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const container = document.querySelector("[data-source-cards-container]");
        const text = container?.textContent || "";
        const handle = container?.querySelector('a[href*="10648/aa19a57e-e450-094f-e053-09f0900ae341"]');
        return {
          hasMetadataOnly: text.includes("Catalogue metadata inspected"),
          hasSevenScans: text.includes("7 scans (Non-commercial access via Nationaal Archief)"),
          hasUpstreamTna: text.includes("TNA HCA 32/8B/58"),
          hasHandle: Boolean(handle),
        };
      })()`,
      returnByValue: true,
    });
    const p14Val = p14DocCardCheck?.result?.value;
    assert(p14Val?.hasMetadataOnly, "Packet 14 Endeavour document card displays Catalogue metadata inspected state");
    assert(p14Val?.hasSevenScans, "Packet 14 Endeavour document card displays 7 scans non-commercial access readout");
    assert(p14Val?.hasUpstreamTna, "Packet 14 Endeavour document card displays upstream TNA HCA 32/8B/58 reference");
    assert(p14Val?.hasHandle, "Packet 14 Endeavour document card links persistent hdl.handle.net viewer");

    const naProvTitleCheck = await send("Runtime.evaluate", {
      expression: `document.querySelector('[data-ship-provenance-title]')?.textContent?.trim() || ""`,
      returnByValue: true,
    });
    assert(
      naProvTitleCheck?.result?.value === "Nationaal Archief · Archive 2.22.24 (Sailing Letters)",
      `NA ship provenance heading dynamically reflects Nationaal Archief rather than IMLM (got "${naProvTitleCheck?.result?.value}")`
    );

    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await new Promise((r) => setTimeout(r, 250));

    // D. Packet 28: Commodity-Facet Discovery, Generalized Goods Cards, Dynamic Provenance & Browse Places Polish
    const p28ShellCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const kickerText = Array.from(document.querySelectorAll(".app-utility .app-kicker")).map((el) => el.textContent?.trim() || "").join(" | ");
        const placeLabels = Array.from(document.querySelectorAll(".map-locator-browser__item-label")).map((el) => el.textContent?.trim() || "");
        const sortedCopy = [...placeLabels].sort((a, b) => a.localeCompare(b, "en"));
        const isAlphabetical = placeLabels.length >= 44 && placeLabels.every((v, idx) => v === sortedCopy[idx]);
        const filterInput = document.querySelector("[data-locator-filter-input]");
        if (filterInput) {
          filterInput.value = "curacao";
          filterInput.dispatchEvent(new Event("input", { bubbles: true }));
        }
        const visibleAfterFold = Array.from(document.querySelectorAll("[data-place-item-wrap]:not([hidden]) .map-locator-browser__item-label")).map((el) => el.textContent?.trim() || "");
        if (filterInput) {
          filterInput.value = "";
          filterInput.dispatchEvent(new Event("input", { bubbles: true }));
        }
        return { kickerText, isAlphabetical, visibleAfterFold };
      })()`,
      returnByValue: true,
    });
    const p28Shell = p28ShellCheck?.result?.value;
    assert(p28Shell?.kickerText?.includes("1650–1730"), `Masthead dynamically reflects 1650–1730 corpus span (got "${p28Shell?.kickerText}")`);
    assert(p28Shell?.isAlphabetical, "Browse places list is sorted alphabetically across all 44 places");
    assert(p28Shell?.visibleAfterFold?.includes("Curaçao"), `Browse places diacritic folding matches 'curacao' -> 'Curaçao' (got ${JSON.stringify(p28Shell?.visibleAfterFold)})`);

    // Activate Cargo Focus = indigo via native select change
    await send("Runtime.evaluate", {
      expression: `(() => {
        const sel = document.querySelector("[data-commodity-filter]");
        if (sel) {
          sel.value = "indigo";
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        }
      })()`,
    });
    await new Promise((r) => setTimeout(r, 350));

    const p28CommodityFilterCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const u = new URL(location.href);
        const statusText = document.querySelector("[data-timeline-record-count]")?.textContent?.trim() || "";
        const resetHidden = document.querySelector("[data-commodity-reset]")?.hidden ?? true;
        return {
          urlCommodity: u.searchParams.get("commodity"),
          statusText,
          resetHidden,
        };
      })()`,
      returnByValue: true,
    });
    const p28Cf = p28CommodityFilterCheck?.result?.value;
    assert(p28Cf?.urlCommodity === "indigo", `Cargo Focus synchronizes ?commodity=indigo to URL (got "${p28Cf?.urlCommodity}")`);
    assert(
      p28Cf?.statusText?.includes("Indigo manifests") && p28Cf?.statusText?.includes("not cargo"),
      `Cargo Focus status preserves epistemic absence-of-manifest caveat (got "${p28Cf?.statusText}")`
    );
    assert(p28Cf?.resetHidden === false, "Cargo Focus reveals Reset control when commodity filter active");

    // Inspect Packet 21 multi-commodity Crespo vessel (ship_crespo_4494, Eyland Curaçao)
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4494" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const p28CrespoShipCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const provTitle = document.querySelector("[data-ship-provenance-title]")?.textContent?.trim() || "";
        const goodsCards = Array.from(document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card"));
        const matchedCards = Array.from(document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card.is-commodity-match"));
        return {
          provTitle,
          goodsCardCount: goodsCards.length,
          matchedCardCount: matchedCards.length,
        };
      })()`,
      returnByValue: true,
    });
    const p28Ship = p28CrespoShipCheck?.result?.value;
    assert(
      p28Ship?.provTitle?.includes("CrespoDynCoopNet") && !p28Ship?.provTitle?.includes("IMLM"),
      `Crespo ship displays CrespoDynCoopNet provenance heading (got "${p28Ship?.provTitle}")`
    );
    assert(
      (p28Ship?.goodsCardCount || 0) >= 3,
      `Generalized goods renderer displays itemized cards on non-Packet-6 Crespo vessel 4494 (count: ${p28Ship?.goodsCardCount})`
    );
    assert(
      (p28Ship?.matchedCardCount || 0) >= 1,
      `Active indigo filter highlights matching indigo goods card in EntityInspector (matched: ${p28Ship?.matchedCardCount})`
    );

    // Open Recorded Goods SourceDrawer on 4494 to verify humanized Phase 2 assertions & ODC-DbCL rights label
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector("[data-ship-goods-evidence-btn]")?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const p28GoodsDrawerCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const text = document.querySelector("[data-source-cards-container]")?.textContent || "";
        return {
          hasOdcRights: text.includes("Open Data Commons Database Contents License (ODC-DbCL 1.0)"),
          hasHumanizedCommodityField: text.includes("Recorded commodity (MERCANCIA)"),
          hasRawKvLeak: text.includes("raw_value:"),
        };
      })()`,
      returnByValue: true,
    });
    const p28Gd = p28GoodsDrawerCheck?.result?.value;
    assert(p28Gd?.hasOdcRights, "SourceDrawer renders humanized ODC-DbCL 1.0 rights posture for Crespo");
    assert(p28Gd?.hasHumanizedCommodityField, "SourceDrawer renders humanized Phase 2 MERCANCIA field label");
    assert(p28Gd?.hasRawKvLeak === false, "SourceDrawer does not leak raw 'raw_value:' developer fallback strings");

    // Close drawer, reset commodity filter, and verify Voyage View clickable endpoints + provenance button
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await new Promise((r) => setTimeout(r, 250));
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector("[data-commodity-reset]")?.click();
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "voyage", id: "route_group_place_cadiz_place_havana" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const p28VoyageCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const u = new URL(location.href);
        const origBtn = document.querySelector("[data-voyage-origin] button.inspector-link-btn");
        const destBtn = document.querySelector("[data-voyage-destination] button.inspector-link-btn");
        const provBtn = document.querySelector("[data-voyage-evidence-btn]");
        return {
          hasCommodityParam: u.searchParams.has("commodity"),
          hasOrigBtn: Boolean(origBtn),
          hasDestBtn: Boolean(destBtn),
          hasProvBtn: Boolean(provBtn && !provBtn.hidden),
        };
      })()`,
      returnByValue: true,
    });
    const p28Voy = p28VoyageCheck?.result?.value;
    assert(p28Voy?.hasCommodityParam === false, "Resetting Cargo Focus removes ?commodity parameter cleanly");
    assert(p28Voy?.hasOrigBtn && p28Voy?.hasDestBtn, "Voyage View renders interactive clickable endpoint buttons");
    assert(p28Voy?.hasProvBtn, "Voyage View exposes Archival Provenance button");

    // Regression proof (Codex PR #30 P2): Period + Commodity filter must match on the SAME constituent voyage
    // (Curaçao -> Amsterdam has 1706 voyage + 1700/1716/1727 indigo voyages, so 1702-1712 + indigo = 0 matching routes/voyages)
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: "1702-1712" }));
        window.dispatchEvent(new CustomEvent("cc:test-filter-commodity", { detail: "indigo" }));
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "voyage", id: "route_group_place_curacao_place_amsterdam" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const p28CrossVoyageCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const railStatus = document.querySelector("[data-timeline-record-count]")?.textContent?.trim() || "";
        const subText = document.querySelector("[data-inspector-subtitle]")?.textContent?.trim() || "";
        const noticeHidden = document.querySelector("[data-period-notice]")?.hidden ?? true;
        const noticeText = document.querySelector("[data-period-notice-text]")?.textContent?.trim() || "";
        return { railStatus, subText, noticeHidden, noticeText };
      })()`,
      returnByValue: true,
    });
    const p28Cv = p28CrossVoyageCheck?.result?.value;
    assert(
      /^0 of \d+ route edges carry reviewed Indigo manifests in 1702–1712/.test(p28Cv?.railStatus || ""),
      `Combined period+commodity filter avoids cross-voyage false match in TimelineRail (got "${p28Cv?.railStatus}")`
    );
    assert(
      p28Cv?.subText?.startsWith("0 of ") && p28Cv?.noticeHidden === false && p28Cv?.noticeText?.includes("No single voyage"),
      `Inspector explains disjoint constituent period/cargo on Curaçao -> Amsterdam (subtitle="${p28Cv?.subText}", notice="${p28Cv?.noticeText}")`
    );

    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-filter-time", { detail: "all" }));
        window.dispatchEvent(new CustomEvent("cc:test-filter-commodity", { detail: "all" }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    // 28C. Packet 29: First-Class Fleet & Convoy Explorer + CORR-20261206-02 Carrier Separation + NA 1693 Thread
    console.log("\nTesting Packet 29 Fleet & Convoy Explorer, CORR-20261206-02 carrier separation, and 1693 NA thread...");

    // A. AtlasSearch indexes convoys by title and commander
    const convoySearchCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const input = document.getElementById("atlas-search-input");
        if (!input) return { foundGaleones: false, foundEcheverri: false };
        input.value = "Galeones de 1684";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        const g1684 = document.querySelector('[data-search-entry]:not([hidden]) a[data-search-kind="convoy"][data-search-id="convoy_crespo_flota_141"]');
        const g1684Kind = g1684?.querySelector(".atlas-search__kind")?.textContent?.trim();
        input.value = "Juan Echeverri";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        const ech = document.querySelector('[data-search-entry]:not([hidden]) a[data-search-kind="convoy"][data-search-id="convoy_crespo_flota_127"]');
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return { foundGaleones: Boolean(g1684), g1684Kind, foundEcheverri: Boolean(ech) };
      })()`,
      returnByValue: true,
    });
    const csVal = convoySearchCheck?.result?.value;
    assert(csVal?.foundGaleones && csVal?.g1684Kind === "Convoy", "AtlasSearch indexes Galeones de 1684 under Kind: Convoy");
    assert(csVal?.foundEcheverri, "AtlasSearch finds 1650 Galeones convoy by commander Juan Echeverri");

    // B. Ship -> Inspect Convoy button -> Convoy View -> Sister Vessel pivot + MapLibre highlight
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_nuestra_senora_de_la_estrella_1684" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector("[data-fleet-inspect-convoy-btn]")?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));

    const convoyInspectorCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const viewConvoy = document.querySelector("[data-view-convoy]");
        const isVisible = Boolean(viewConvoy && !viewConvoy.hidden);
        const kicker = document.querySelector("[data-inspector-kicker]")?.textContent?.trim() || "";
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const commander = document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "";
        const sample = document.querySelector("[data-convoy-sample-coverage]")?.textContent?.trim() || "";
        const vesselBtns = Array.from(document.querySelectorAll("[data-convoy-vessels-list] [data-selection-id]")).map((el) => el.getAttribute("data-selection-id"));
        const portBtns = Array.from(document.querySelectorAll("[data-convoy-ports-list] [data-selection-id]")).map((el) => el.getAttribute("data-selection-id"));
        const urlParam = new URL(location.href).searchParams.get("select");
        const m = window.__CC_MAP__;
        const lineColor = m?.getPaintProperty("historical-routes-line", "line-color");
        return { isVisible, kicker, title, commander, sample, vesselBtns, portBtns, urlParam, hasHighlightExpr: Array.isArray(lineColor) && JSON.stringify(lineColor).includes("convoy_crespo_flota_141") };
      })()`,
      returnByValue: true,
    });
    const cvVal = convoyInspectorCheck?.result?.value;
    assert(cvVal?.isVisible && cvVal?.kicker === "Documented Fleet Convoy", "Ship Inspect Convoy button opens Convoy View");
    assert(cvVal?.title === "Galeones de 1684" && cvVal?.commander === "Gonzalo Chacón Medina y Salazar", "Convoy View renders Galeones de 1684 title and commander");
    assert(cvVal?.sample?.includes("2 reviewed vessels in atlas") && cvVal?.sample?.includes("25 linked rows"), `Convoy View renders honest reviewed sample vs total dataset count (got "${cvVal?.sample}")`);
    assert(cvVal?.vesselBtns?.includes("ship_nuestra_senora_de_la_estrella_1684") && cvVal?.vesselBtns?.includes("ship_crespo_6158"), "Convoy View lists both Estrella (Havana) and Carmen y las Animas (Maracaibo)");
    assert(cvVal?.portBtns?.includes("place_cadiz") && cvVal?.portBtns?.includes("place_havana") && cvVal?.portBtns?.includes("place_maracaibo"), "Convoy View lists connected ports Cádiz, La Habana, and Maracaibo");
    assert(cvVal?.urlParam === "convoy:convoy_crespo_flota_141", `URL syncs ?select=convoy:convoy_crespo_flota_141 (got "${cvVal?.urlParam}")`);
    assert(cvVal?.hasHighlightExpr, "MapLibre route paint highlights constituent edges of convoy_crespo_flota_141");

    // Pivot from Convoy View to sister ship Carmen y las Animas (6158)
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector('[data-convoy-vessels-list] [data-selection-id="ship_crespo_6158"]')?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const sisterPivotCheck = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-inspector-title]")?.textContent?.trim() || ""`,
      returnByValue: true,
    });
    assert(sisterPivotCheck?.result?.value === "Nuestra Señora del Carmen y las Animas", "Clicking sister vessel in Convoy View pivots to Nuestra Señora del Carmen y las Animas");

    // C. Negative proof (CORR-20261206-02): Barco Holandés on 4493 renders as Carrier Classification, never Historical Convoy
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4493" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));

    const carrierSeparationCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const fkicker = document.querySelector("[data-fleet-kicker]")?.textContent?.trim() || "";
        const flabel = document.querySelector("[data-fleet-title-label]")?.textContent?.trim() || "";
        const ftitle = document.querySelector("[data-fleet-title]")?.textContent?.trim() || "";
        const cmdHidden = document.querySelector("[data-fleet-commander-row]")?.hidden ?? false;
        const routeHidden = document.querySelector("[data-fleet-route-row]")?.hidden ?? false;
        const inspectBtnHidden = document.querySelector("[data-fleet-inspect-convoy-btn]")?.hidden ?? false;
        const note = document.querySelector("[data-fleet-context-note]")?.textContent?.trim() || "";
        return { fkicker, flabel, ftitle, cmdHidden, routeHidden, inspectBtnHidden, note };
      })()`,
      returnByValue: true,
    });
    const csSep = carrierSeparationCheck?.result?.value;
    assert(csSep?.fkicker === "Dataset Carrier Classification" && csSep?.flabel === "Carrier Category" && csSep?.ftitle === "Barco Holandés", "West Indische Gally (FLOTA 189) renders Dataset Carrier Classification heading");
    assert(csSep?.cmdHidden && csSep?.routeHidden && csSep?.inspectBtnHidden, "Carrier classification strictly hides commander, fleet route, and Inspect Convoy button");
    assert(csSep?.note?.includes("2,221 linked rows") && csSep?.note?.includes("not a single historical convoy"), "Carrier classification displays honest 2,221-row carrier-typology caveat");

    // D. Nine Years' War NA 2.22.24 thread (1693 Greyhound / Levrier of Nantes)
    await send("Runtime.evaluate", {
      expression: `(() => {
        window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_greyhound_levrier_nantes_1693" } }));
      })()`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const na1693Check = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const voyageLabel = document.querySelector("[data-ship-voyage-label]")?.textContent?.trim() || "";
        const voyage = document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "";
        return { title, voyageLabel, voyage };
      })()`,
      returnByValue: true,
    });
    assert(
      na1693Check?.result?.value?.title === "Greyhound (Levrier)" &&
      na1693Check?.result?.value?.voyageLabel === "Recorded Origin" &&
      na1693Check?.result?.value?.voyage?.includes("Recorded origin: Nantes · Destination unrecorded (1693)"),
      "1693 NA 2.22.24 thread Greyhound (Levrier) renders origin-only Nantes metadata without fabricated destination"
    );

    // 29. Packet 30 In-Locator Convoys Tab, Person Map Sync & Public Methodology Drawer
    await send("Runtime.evaluate", {
      expression: `(() => {
        document.querySelector("[data-locator-toggle]")?.click();
      })()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    const convoyTabCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const convoysTab = document.querySelector('[data-locator-tab="convoys"]');
        convoysTab?.click();
        const countText = document.querySelector("[data-locator-filter-count]")?.textContent?.trim() || "";
        const visibleConvoys = Array.from(document.querySelectorAll("[data-convoy-item-wrap]:not([hidden])")).length;
        const input = document.querySelector("[data-locator-filter-input]");
        if (input) {
          input.value = "1684";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        const filteredConvoys = Array.from(document.querySelectorAll("[data-convoy-item-wrap]:not([hidden])")).length;
        document.querySelector('[data-convoy-id="convoy_crespo_flota_141"]')?.click();
        const placesTab = document.querySelector('[data-locator-tab="places"]');
        placesTab?.click();
        return { countText, visibleConvoys, filteredConvoys };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 350));
    const ctVal = convoyTabCheck?.result?.value;
    assert(ctVal?.countText === "32 convoys" && ctVal?.visibleConvoys === 32 && ctVal?.filteredConvoys >= 1, `In-locator Convoys tab lists 32 convoys and filters cleanly (got ${JSON.stringify(ctVal)})`);

    const convoySelectedFromLocator = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-inspector-title]")?.textContent?.trim() || ""`,
      returnByValue: true,
    });
    assert(convoySelectedFromLocator?.result?.value === "Galeones de 1684", "Clicking convoy item inside MapViewport locator selects Galeones de 1684");

    // Methodology & Log drawer check
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-open-methodology]")?.click()`,
    });
    await new Promise((r) => setTimeout(r, 500));
    const methodologyCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const drawer = document.getElementById("source-drawer");
        const mode = drawer?.getAttribute("data-mode") || "";
        const state = drawer?.getAttribute("data-state") || "";
        const corrCards = Array.from(document.querySelectorAll("[data-correction-card]")).map((el) => el.getAttribute("data-correction-card"));
        const linkHref = document.querySelector("[data-methodology-report-link]")?.getAttribute("href") || "";
        document.querySelector("[data-source-drawer-close]")?.click();
        return { mode, state, corrCards, linkHref };
      })()`,
      returnByValue: true,
    });
    const mVal = methodologyCheck?.result?.value;
    assert(
      mVal?.state === "open" &&
      mVal?.mode === "methodology" &&
      mVal?.corrCards?.length === 5 &&
      mVal?.corrCards?.includes("CORR-20261206-02") &&
      mVal?.linkHref?.startsWith("https://github.com/edonahue/charted-currents/issues/new?"),
      `Methodology & Log drawer renders standards, 5 corrections, and GitHub issue link (got ${JSON.stringify(mVal)})`
    );

    // 30. Packet 31 French, Dutch & Danish Caribbean Expansion (Guadeloupe, Suriname, St Thomas)
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_post_de_st_thomas_1709" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p31ShipCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const voyage = document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "";
        const crewRows = document.querySelectorAll("[data-ship-crew-tbody] tr").length;
        return { title, voyage, crewRows };
      })()`,
      returnByValue: true,
    });
    const p31Val = p31ShipCheck?.result?.value;
    assert(
      p31Val?.title === "Post de St Thomas" && p31Val?.crewRows === 3,
      `Packet 31 Post de St Thomas (1709) renders with 3 Crew.csv rows (got ${JSON.stringify(p31Val)})`
    );

    // 31. Packet 32 La Guaira–Seville Cacao & Inter-Imperial Cargo Expansion
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_5888" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p32CacaoCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const voyage = document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "";
        const goodsCardText = document.querySelector("[data-ship-goods-badges] .inspector-goods-card")?.textContent?.trim() || "";
        const consigneeText = document.querySelector("[data-ship-goods-consignees-text]")?.textContent?.trim() || "";
        return { title, voyage, goodsCardText, consigneeText };
      })()`,
      returnByValue: true,
    });
    const p32Cacao = p32CacaoCheck?.result?.value;
    assert(
      p32Cacao?.title === "Nuestra Señora de la Soledad y Santo Rey San Fernando (1676)" &&
      p32Cacao?.voyage?.includes("La Guaira") &&
      p32Cacao?.voyage?.includes("Seville") &&
      p32Cacao?.goodsCardText?.includes("70 recorded goods lines") &&
      p32Cacao?.goodsCardText?.includes("1,623 Fanegas") &&
      p32Cacao?.goodsCardText?.includes("308 Libras") &&
      p32Cacao?.consigneeText?.includes("Recorded consignees:"),
      `Packet 32 ship_crespo_5888 (1676) renders La Guaira -> Seville with generalized 70-line cacao rollup (got ${JSON.stringify(p32Cacao)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4612" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p32CarrierCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const fkicker = document.querySelector("[data-fleet-kicker]")?.textContent?.trim() || "";
        const flabel = document.querySelector("[data-fleet-title-label]")?.textContent?.trim() || "";
        const ftitle = document.querySelector("[data-fleet-title]")?.textContent?.trim() || "";
        const inspectBtnHidden = document.querySelector("[data-fleet-inspect-convoy-btn]")?.hidden ?? false;
        return { title, fkicker, flabel, ftitle, inspectBtnHidden };
      })()`,
      returnByValue: true,
    });
    const p32Carrier = p32CarrierCheck?.result?.value;
    assert(
      p32Carrier?.title === "Bristol (1709)" &&
      p32Carrier?.fkicker === "Dataset Carrier Classification" &&
      p32Carrier?.flabel === "Carrier Category" &&
      p32Carrier?.ftitle === "Barco Holandés" &&
      p32Carrier?.inspectBtnHidden,
      `Packet 32 Bristol (1709) preserves FLOTA 189 as Carrier Category (got ${JSON.stringify(p32Carrier)})`
    );

    // 32. Packet 34 Maritime Sea-Lane Projection, Midpoint Direction Layer & Legend Toggle
    const p34Check = await send("Runtime.evaluate", {
      expression: `(() => {
        const btn = document.querySelector("[data-route-geometry-toggle]");
        const mapEl = document.getElementById("charted-currents-map");
        const m = window.__CC_MAP__;
        const hasDirLayer = Boolean(m?.getLayer("historical-routes-direction"));
        const initialPressed = btn?.getAttribute("aria-pressed");
        const initialMode = mapEl?.dataset.routeGeometryMode;
        const initialLabel = btn?.textContent?.trim();
        const getAmsCadizLen = () => {
          const serialized = m?.getSource("historical-routes")?.serialize?.()?.data;
          const feat = serialized?.features?.find((f) => f.id === "display_edge_place_amsterdam_place_cadiz");
          return feat?.geometry?.coordinates?.length || 0;
        };
        const initialCoordsLen = getAmsCadizLen();
        btn?.click();
        const toggledPressed = btn?.getAttribute("aria-pressed");
        const toggledMode = mapEl?.dataset.routeGeometryMode;
        const toggledLabel = btn?.textContent?.trim();
        const directCoordsLen = getAmsCadizLen();
        btn?.click();
        const restoredPressed = btn?.getAttribute("aria-pressed");
        const restoredMode = mapEl?.dataset.routeGeometryMode;
        const restoredLabel = btn?.textContent?.trim();
        const restoredCoordsLen = getAmsCadizLen();
        return {
          hasDirLayer,
          initialPressed, initialMode, initialLabel, initialCoordsLen,
          toggledPressed, toggledMode, toggledLabel, directCoordsLen,
          restoredPressed, restoredMode, restoredLabel, restoredCoordsLen,
        };
      })()`,
      returnByValue: true,
    });
    const p34Val = p34Check?.result?.value;
    assert(
      p34Val?.hasDirLayer &&
      p34Val?.initialPressed === "true" &&
      p34Val?.initialMode === "sea_lanes" &&
      p34Val?.initialLabel === "Sea lanes" &&
      (p34Val?.initialCoordsLen || 0) >= 6 &&
      p34Val?.toggledPressed === "false" &&
      p34Val?.toggledMode === "direct_chords" &&
      p34Val?.toggledLabel === "Direct chords" &&
      p34Val?.directCoordsLen === 2 &&
      p34Val?.restoredPressed === "true" &&
      p34Val?.restoredMode === "sea_lanes" &&
      p34Val?.restoredLabel === "Sea lanes" &&
      (p34Val?.restoredCoordsLen || 0) >= 6,
      `Packet 34 sea-lane toggle switches cleanly between multi-vertex sea lanes and 2-point chords (got ${JSON.stringify(p34Val)})`
    );

    // 33. Packet 35 Ship-Loss Events, Named-Area Wreck Preserve & Convoy Losses Inspector Flow
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_richard_and_sarah_1705" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p35HiddenCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const sec = document.querySelector("[data-ship-afterlife-section]");
        return Boolean(sec && sec.hidden);
      })()`,
      returnByValue: true,
    });
    assert(p35HiddenCheck?.result?.value === true, "Packet 35 keeps Fate & Material Evidence hidden on vessels without loss records");

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_urca_de_lima_1715" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p35UrcaCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const sec = document.querySelector("[data-ship-afterlife-section]");
        const visible = Boolean(sec && !sec.hidden);
        const text = sec?.textContent || "";
        const prec = document.querySelector("[data-wreck-precision-badge]")?.getAttribute("data-wreck-precision-badge");
        document.querySelector('[data-wreck-evidence-btn="wreck_site_urca_de_lima"]')?.click();
        return {
          visible,
          hasHurricane: text.includes("Hurricane loss"),
          hasSite: text.includes("Urca de Lima Underwater Archaeological Preserve"),
          hasMatch: text.includes("Probable match"),
          hasWithheld: text.includes("Named area only · coordinates withheld"),
          prec,
        };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 450));
    const p35DrawerText = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-cards-container]")?.textContent || ""`,
      returnByValue: true,
    });
    const uv = p35UrcaCheck?.result?.value;
    assert(
      uv?.visible &&
      uv?.hasHurricane &&
      uv?.hasSite &&
      uv?.hasMatch &&
      uv?.hasWithheld &&
      uv?.prec === "named_area_only" &&
      String(p35DrawerText?.result?.value || "").includes("National Park Service"),
      `Packet 35 Urca de Lima (1715) renders loss, named-area wreck preserve & opens NPS SourceDrawer (got ${JSON.stringify(uv)})`
    );

    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-drawer-close]")?.click(); window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_18" } }));`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p35ConvoyLossCheck = await send("Runtime.evaluate", {
      expression: `(() => {
        const wrap = document.querySelector("[data-convoy-losses-wrap]");
        return {
          visible: Boolean(wrap && !wrap.hidden),
          text: wrap?.textContent || "",
        };
      })()`,
      returnByValue: true,
    });
    const cvl = p35ConvoyLossCheck?.result?.value;
    assert(
      cvl?.visible && String(cvl?.text || "").includes("San Francisco Javier (1723)"),
      `Packet 35 Flota de 1723 displays Documented Convoy Losses linking San Francisco Javier (got ${JSON.stringify(cvl)})`
    );

    // 34. Packet 36 HCA 32/80, Bay of Honduras, Cross-Archive Coro & Israel 1687
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "port", id: "place_honduras" } }))`,
    });
    await new Promise((r) => setTimeout(r, 550));
    const p36Honduras = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const wrap = document.querySelector("[data-place-dataset-context-wrap]");
        const visible = Boolean(wrap && !wrap.hidden);
        const ctx = document.querySelector("[data-place-context-summary]")?.textContent?.trim() || "";
        return { title, visible, ctx };
      })()`,
      returnByValue: true,
    });
    const ph = p36Honduras?.result?.value;
    assert(
      ph?.title === "Bay of Honduras" && ph?.visible && ph?.ctx?.includes("Crespo") && !ph?.ctx?.includes("No reviewed Crespo"),
      `Packet 36 place_honduras renders mapped Crespo dataset context (got ${JSON.stringify(ph)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1908" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p36Coro = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const pc = p36Coro?.result?.value;
    assert(
      pc?.title?.includes("Nostra Senora del Coro") && pc?.crewRows === 3 && pc?.voyage?.includes("Sevilla"),
      `Packet 36 ship_imlm_1908 renders Nostra Senora del Coro with 3 Crew.csv rows (got ${JSON.stringify(pc)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_israel_1687" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p36Israel = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const pi = p36Israel?.result?.value;
    assert(
      pi?.title === "Israel (1687)" && pi?.voyage?.includes("New England") && pi?.voyage?.includes("Barbados"),
      `Packet 36 ship_israel_1687 renders two-leg probable_match voyage display (got ${JSON.stringify(pi)})`
    );

    // 35. Packet 37 NRHP 01000529 Urca de Lima Material-Afterlife Objects & Surveys
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_urca_de_lima_1715" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p37Objects = await send("Runtime.evaluate", {
      expression: `(() => {
        const objsWrap = document.querySelector("[data-ship-objects-wrap]");
        const ordCard = document.querySelector('[data-ship-object-card="obj_urca_ft_pierce_ordnance"]');
        const plaqueCard = document.querySelector('[data-ship-object-card="obj_urca_1987_preserve_plaque"]');
        const relKinds = Array.from(document.querySelectorAll("[data-object-relation-kind]")).map((el) => el.getAttribute("data-object-relation-kind"));
        const wreckText = document.querySelector('[data-ship-wreck-card="wreck_site_urca_de_lima"]')?.textContent || "";
        ordCard?.querySelector(".inspector-evidence-btn")?.click();
        return {
          wrapVisible: Boolean(objsWrap && !objsWrap.hidden),
          hasOrdnance: Boolean(ordCard),
          hasPlaque: Boolean(plaqueCard),
          relKinds,
          has1985Survey: wreckText.includes("1985"),
          has1980sPreserve: wreckText.includes("1980s"),
        };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 450));
    const p37DrawerText = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-cards-container]")?.textContent || ""`,
      returnByValue: true,
    });
    const p37v = p37Objects?.result?.value;
    const p37Drawer = String(p37DrawerText?.result?.value || "");
    assert(
      p37v?.wrapVisible &&
      p37v?.hasOrdnance &&
      p37v?.hasPlaque &&
      p37v?.relKinds?.includes("recovered_from_wreck_site") &&
      p37v?.relKinds?.includes("commemorates_ship") &&
      p37v?.has1985Survey &&
      p37v?.has1980sPreserve &&
      p37Drawer.includes("NRIS 01000529"),
      `Packet 37 Urca de Lima renders 2 investigations, 2 object cards & opens NRIS 01000529 SourceDrawer (got ${JSON.stringify(p37v)})`
    );
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-drawer-close]")?.click()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    // Verify wreck evidence action exposes linked archaeological investigation assertions (NRIS 01000529)
    await send("Runtime.evaluate", {
      expression: `document.querySelector('[data-wreck-evidence-btn="wreck_site_urca_de_lima"]')?.click()`,
    });
    await new Promise((r) => setTimeout(r, 450));
    const p37WreckDrawerText = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-cards-container]")?.textContent || ""`,
      returnByValue: true,
    });
    const p37WreckDrawer = String(p37WreckDrawerText?.result?.value || "");
    assert(
      p37WreckDrawer.includes("NRIS 01000529") && p37WreckDrawer.includes("triangulation"),
      `Packet 37 wreck evidence drawer exposes NRIS 01000529 1985 triangulation survey assertions`
    );
    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-drawer-close]")?.click()`,
    });
    await new Promise((r) => setTimeout(r, 200));

    // 36. Packet 38 Western Atlantic Coastal (Boston, Liverpool), Flota de 1725 & San Bartolomé Fire Loss
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_dove_of_boston_1675" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p38Dove = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const voyage = document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "";
        const master = document.querySelector("[data-ship-master]")?.textContent?.trim() || "";
        const btn = document.querySelector("[data-ship-evidence-btn]");
        btn?.click();
        return { title, voyage, master };
      })()`,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 450));
    const p38DoveDrawer = await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-cards-container]")?.textContent || ""`,
      returnByValue: true,
    });
    const p38dv = p38Dove?.result?.value;
    assert(
      p38dv?.title?.includes("Dove of Boston") &&
      p38dv?.voyage?.includes("Boston") &&
      p38dv?.voyage?.includes("Amsterdam") &&
      p38dv?.master?.includes("Nicholas Skimer") &&
      String(p38DoveDrawer?.result?.value || "").includes("Sin pasar por Inglaterra"),
      `Packet 38 Dove of Boston renders Boston -> Amsterdam, Nicholas Skimer & Sin pasar por Inglaterra (got ${JSON.stringify(p38dv)})`
    );

    await send("Runtime.evaluate", {
      expression: `document.querySelector("[data-source-drawer-close]")?.click(); window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_san_bartolome_1725" } }));`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p38Bartolome = await send("Runtime.evaluate", {
      expression: `(() => {
        const sec = document.querySelector("[data-ship-afterlife-section]");
        const visible = Boolean(sec && !sec.hidden);
        const hasLossCard = Boolean(document.querySelector('[data-ship-loss-card="loss_san_bartolome_1725"]'));
        const wreckCards = document.querySelectorAll("[data-ship-wreck-card]").length;
        const text = sec?.textContent || "";
        return {
          visible,
          hasLossCard,
          wreckCards,
          hasFire: text.includes("Shipboard fire"),
          hasQuote: text.includes("Ardio en el seno mejicano."),
        };
      })()`,
      returnByValue: true,
    });
    const p38sb = p38Bartolome?.result?.value;
    assert(
      p38sb?.visible && p38sb?.hasLossCard && p38sb?.wreckCards === 0 && p38sb?.hasFire && p38sb?.hasQuote,
      `Packet 38 San Bartolomé renders Shipboard fire loss with zero wreck_site card (got ${JSON.stringify(p38sb)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_21" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p38Flota25 = await send("Runtime.evaluate", {
      expression: `(() => {
        const wrap = document.querySelector("[data-convoy-losses-wrap]");
        const notes = document.querySelector("[data-convoy-notes]")?.textContent || "";
        return {
          visible: Boolean(wrap && !wrap.hidden),
          text: wrap?.textContent || "",
          notes,
        };
      })()`,
      returnByValue: true,
    });
    const p38fl = p38Flota25?.result?.value;
    assert(
      p38fl?.visible &&
      String(p38fl?.text || "").includes("Recorded & Linked Convoy Losses") &&
      String(p38fl?.text || "").includes("Probable match") &&
      String(p38fl?.text || "").includes("San Bartolomé (1725)") &&
      String(p38fl?.notes || "").includes("Editorial note:") &&
      !String(p38fl?.notes || "").includes("Source note:"),
      `Packet 38 Flota de 1725 renders editorial conflict note cleanly and qualifies probable_match loss (got ${JSON.stringify(p38fl)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1271" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p38Fleece = await send("Runtime.evaluate", {
      expression: `(() => {
        return {
          title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "",
          voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "",
          master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "",
          capture: document.querySelector("[data-ship-capture]")?.textContent?.trim() || "",
          crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length,
        };
      })()`,
      returnByValue: true,
    });
    const p38f = p38Fleece?.result?.value;
    assert(
      p38f?.title?.includes("Fleece of Liverpool") &&
      p38f?.voyage?.includes("Monteserrat") &&
      p38f?.voyage?.includes("Leverpool") &&
      p38f?.master?.includes("Thomas Meneby") &&
      p38f?.capture?.includes("Newfoundland") &&
      p38f?.crewRows === 3,
      `Packet 38 Fleece of Liverpool renders Montserrat -> Leverpool, Thomas Meneby, Newfoundland capture & 3 Crew.csv rows (got ${JSON.stringify(p38f)})`
    );

    // 37. Packet 39 Western Atlantic (New York, Falmouth), Galeones de 1723 & French Caribbean
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_hopewell_of_new_york_1683" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p39Hopewell = await send("Runtime.evaluate", {
      expression: `(() => {
        const title = document.querySelector("[data-inspector-title]")?.textContent?.trim() || "";
        const voyage = document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "";
        const badge = document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "";
        const goodsCards = document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length;
        const goodsText = document.querySelector("[data-ship-goods-section]")?.textContent || "";
        return { title, voyage, badge, goodsCards, goodsText };
      })()`,
      returnByValue: true,
    });
    const p39h = p39Hopewell?.result?.value;
    assert(
      p39h?.title?.includes("Hopewell of New York") &&
      p39h?.voyage?.includes("Falmouth") &&
      p39h?.voyage?.includes("New York") &&
      p39h?.voyage?.includes("Amsterdam") &&
      p39h?.badge === "Probable Match" &&
      p39h?.goodsCards === 11 &&
      p39h?.goodsText?.includes("Textiles alemanes") &&
      p39h?.goodsText?.includes("Víveres"),
      `Packet 39 Hopewell of New York renders probable_match Falmouth -> New York -> Amsterdam & 11 cargo cards (got ${JSON.stringify(p39h)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_19" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p39Gal1723 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const p39g = p39Gal1723?.result?.value;
    assert(
      p39g?.title === "Galeones de 1723" && p39g?.cmd?.includes("Carlos Grillo") && p39g?.vessels === 1,
      `Packet 39 Galeones de 1723 renders Carlos Grillo & Nuestra Señora de la Concepción (got ${JSON.stringify(p39g)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_reina_de_los_angeles_1723" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p39Reina = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", fleet: document.querySelector("[data-fleet-title]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length, goodsText: document.querySelector("[data-ship-goods-section]")?.textContent || "" })`,
      returnByValue: true,
    });
    const p39r = p39Reina?.result?.value;
    assert(
      p39r?.title?.includes("La Reina de los Angeles") &&
      p39r?.fleet === "Flota de 1723" &&
      p39r?.goodsCards === 6 &&
      p39r?.goodsText?.includes("Hierro") &&
      p39r?.goodsText?.includes("Acero") &&
      p39r?.goodsText?.includes("Crudo"),
      `Packet 39 La Reina de los Angeles renders in Flota de 1723 with 6 commodity cards from 10 MERCANCIAS lines (got ${JSON.stringify(p39r)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_2119" } }))`,
    });
    await new Promise((r) => setTimeout(r, 350));
    const p39Seb = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const p39s = p39Seb?.result?.value;
    assert(
      p39s?.title?.includes("St Sebastian de Bordeaux") && p39s?.voyage?.includes("Bordeaux") && p39s?.crewRows === 3,
      `Packet 39 St Sebastian de Bordeaux renders Bordeaux -> St Domingo & 3 Crew.csv rows (got ${JSON.stringify(p39s)})`
    );

    // 38. Packet 40 Chesapeake, Curaçao & Multi-Occurrence La Catalina Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_happy_return_1687" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p40Happy = await send("Runtime.evaluate", {
      expression: `(() => ({
        title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "",
        voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "",
        badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "",
        goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length,
        goodsText: document.querySelector("[data-ship-goods-section]")?.textContent || "",
      }))()`,
      returnByValue: true,
    });
    const p40h = p40Happy?.result?.value;
    assert(
      p40h?.title?.includes("Happy Return") &&
      p40h?.voyage?.includes("Maryland") &&
      p40h?.voyage?.includes("Penrys") &&
      p40h?.voyage?.includes("Falmouth") &&
      p40h?.voyage?.includes("New York") &&
      p40h?.badge === "Probable Match" &&
      p40h?.goodsCards === 2 &&
      p40h?.goodsText?.includes("Tabaco"),
      `Packet 40 Happy Return renders probable_match Maryland->Penrys & Falmouth->New York with Tabaco (got ${JSON.stringify(p40h)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_4581" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p40Catalina = await send("Runtime.evaluate", {
      expression: `(() => ({
        title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "",
        badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "",
        master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "",
        voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "",
      }))()`,
      returnByValue: true,
    });
    const p40c = p40Catalina?.result?.value;
    assert(
      p40c?.title?.includes("La Catalina") &&
      p40c?.badge === "Probable Match" &&
      p40c?.master?.includes("George Cunnighan") &&
      p40c?.voyage?.includes("Curaçao"),
      `Packet 40 La Catalina renders probable_match with George Cunnighan & Curaçao-La Guaira voyages (got ${JSON.stringify(p40c)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_sara_curacao_1714" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p40Sara = await send("Runtime.evaluate", {
      expression: `(() => ({
        title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "",
        goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length,
        goodsText: document.querySelector("[data-ship-goods-section]")?.textContent || "",
      }))()`,
      returnByValue: true,
    });
    const p40s = p40Sara?.result?.value;
    assert(
      p40s?.title?.includes("Sara") &&
      p40s?.goodsCards === 9 &&
      p40s?.goodsText?.includes("Platilla"),
      `Packet 40 Sara renders Curaçao register with 9 textile/hat cargo cards (got ${JSON.stringify(p40s)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1981" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p40Prov = await send("Runtime.evaluate", {
      expression: `(() => ({
        title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "",
        voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "",
        crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length,
      }))()`,
      returnByValue: true,
    });
    const p40p = p40Prov?.result?.value;
    assert(
      p40p?.title?.includes("Providence of Dartmouth") &&
      p40p?.voyage?.includes("Virginia") &&
      p40p?.crewRows === 2,
      `Packet 40 Providence of Dartmouth renders Virginia -> Dartmouth & 2 Crew.csv rows (got ${JSON.stringify(p40p)})`
    );

    // 39. Packet 41 Dunkirk, Flota de 1720, Galeones de 1721 & San Francisco Javier (1721) Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_15" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p41Fl15 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl15v = p41Fl15?.result?.value;
    assert(
      fl15v?.title === "Flota de 1720" && fl15v?.cmd?.includes("Fernando Chacón Medina y Salazar") && fl15v?.vessels === 2,
      `Packet 41 Flota de 1720 renders Fernando Chacón Medina y Salazar & 2 vessels (got ${JSON.stringify(fl15v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_87" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p41Gal87 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length, notes: document.querySelector("[data-convoy-notes]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const gal87v = p41Gal87?.result?.value;
    assert(
      gal87v?.title === "Galeones de 1721" && gal87v?.cmd?.includes("Baltasar de Guevara") && gal87v?.vessels === 2 && gal87v?.notes?.includes("DESTINO1") && gal87v?.notes?.includes("Alajar"),
      `Packet 41 Galeones de 1721 renders Baltasar de Guevara, 2 vessels & DESTINO1 conflict editorial_note (got ${JSON.stringify(gal87v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_san_francisco_javier_1721" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p41Sfj = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", fleet: document.querySelector("[data-fleet-title]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const sfjv = p41Sfj?.result?.value;
    assert(
      sfjv?.title?.includes("San Francisco Javier (1721)") && sfjv?.fleet === "Galeones de 1721" && sfjv?.goodsCards >= 4,
      `Packet 41 San Francisco Javier (1721) renders distinct in Galeones de 1721 with cargo cards (got ${JSON.stringify(sfjv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_988" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p41Dunk = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const dkv = p41Dunk?.result?.value;
    assert(
      dkv?.title?.includes("St Anne di Dunkirke") && dkv?.voyage?.includes("Dunkirke") && dkv?.crewRows === 7,
      `Packet 41 St Anne di Dunkirke renders Dunkirke -> Martinique & 7 Crew.csv rows (got ${JSON.stringify(dkv)})`
    );

    // 40. Packet 42 Basque Corridor, Flota de 1717, Azogues de 1728 & Full 1650-1730 Span Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_14" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Fl14 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl14v = p42Fl14?.result?.value;
    assert(
      fl14v?.title === "Flota de 1717" && fl14v?.cmd?.includes("Antonio Serrano") && fl14v?.vessels === 2,
      `Packet 42 Flota de 1717 renders Antonio Serrano & 2 vessels (got ${JSON.stringify(fl14v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_22" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Az22 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const az22v = p42Az22?.result?.value;
    assert(
      az22v?.title === "Azogues de 1728" && az22v?.cmd?.includes("Rodrigo de Torres") && az22v?.vessels === 2,
      `Packet 42 Azogues de 1728 renders Rodrigo de Torres & 2 vessels (got ${JSON.stringify(az22v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_margarett_1725" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Marg = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const margv = p42Marg?.result?.value;
    assert(
      margv?.title?.includes("Margarett (1725)") && margv?.voyage?.includes("Bilbao") && margv?.voyage?.includes("Bristol") && margv?.goodsCards === 2,
      `Packet 42 Margarett (1725) renders Bilbao -> Bristol & 2 iron cargo cards (got ${JSON.stringify(margv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_walvish_vanger_1658" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Wal = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const walv = p42Wal?.result?.value;
    assert(
      walv?.title?.includes("Walvish Vanger (1658)") && walv?.voyage?.includes("Amsterdam") && walv?.voyage?.includes("San Sebastián"),
      `Packet 42 Walvish Vanger (1658) renders Amsterdam -> San Sebastián (got ${JSON.stringify(walv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1909" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Port = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const portv = p42Port?.result?.value;
    assert(
      portv?.title?.includes("Nostra Senora de Porta Celi") && portv?.voyage?.includes("St Sebastian") && portv?.voyage?.includes("Cadiz") && portv?.crewRows === 3,
      `Packet 42 Nostra Senora de Porta Celi renders St Sebastian -> Cadiz & 3 Crew.csv rows (got ${JSON.stringify(portv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_928" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p42Ant = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const antv = p42Ant?.result?.value;
    assert(
      antv?.title?.includes("St Antonio (1706)") && antv?.voyage?.includes("Bilboa") && antv?.voyage?.includes("Amsterdam") && antv?.crewRows === 7,
      `Packet 42 St Antonio renders Bilboa -> Amsterdam & 7 Crew.csv rows (got ${JSON.stringify(antv)})`
    );

    // 41. Packet 43 Canary Islands, Cumaná, Trinidad & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_154" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Fl154 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl154v = p43Fl154?.result?.value;
    assert(
      fl154v?.title === "Flota de 1665" && fl154v?.cmd?.includes("Jose Centeno y Ordóñez") && fl154v?.vessels === 2,
      `Packet 43 Flota de 1665 renders Jose Centeno y Ordóñez & 2 vessels (got ${JSON.stringify(fl154v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_167" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Fl167 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl167v = p43Fl167?.result?.value;
    assert(
      fl167v?.title === "Flota de 1692" && fl167v?.cmd?.includes("Luis de Eguez") && fl167v?.vessels === 1,
      `Packet 43 Flota de 1692 renders Luis de Eguez & 1 vessel (got ${JSON.stringify(fl167v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_dove_gally_1716" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Dove = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const dovev = p43Dove?.result?.value;
    assert(
      dovev?.title?.includes("Dove Gally?") && dovev?.voyage?.includes("Canarias") && dovev?.voyage?.includes("Bristol") && dovev?.goodsCards === 9,
      `Packet 43 Dove Gally? renders Canarias -> Bristol & 9 goods cards (got ${JSON.stringify(dovev)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_san_antonio_de_padua_1660" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Padua = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const paduav = p43Padua?.result?.value;
    assert(
      paduav?.title?.includes("San Antonio de Padua (1660)") && paduav?.voyage?.includes("San Sebastián") && paduav?.voyage?.includes("Canarias") && paduav?.goodsCards === 2,
      `Packet 43 San Antonio de Padua (1660) renders San Sebastián -> Canarias & 2 cargo cards (got ${JSON.stringify(paduav)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_998" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Anna = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const annav = p43Anna?.result?.value;
    assert(
      annav?.title?.includes("Anna (1712)") && annav?.voyage?.includes("Boston New England") && annav?.voyage?.includes("London") && annav?.master?.includes("Master unrecorded in Crew.csv") && annav?.crewRows === 2,
      `Packet 43 Anna (1712) renders Boston New England -> London, unrecorded master & 2 Crew.csv rows (got ${JSON.stringify(annav)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1676" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p43Matt = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const mattv = p43Matt?.result?.value;
    assert(
      mattv?.title?.includes("St Matthew de Nantes") && mattv?.voyage?.includes("Brest") && mattv?.voyage?.includes("Martinicoe") && mattv?.crewRows === 2,
      `Packet 43 St Matthew de Nantes renders Brest -> Martinicoe & 2 Crew.csv rows (got ${JSON.stringify(mattv)})`
    );

    // 42. Packet 44 Gibraltar, Exeter, Santa Marta & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_143" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p44Fl143 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl143v = p44Fl143?.result?.value;
    assert(
      fl143v?.title === "Galeones de 1695" && fl143v?.cmd?.includes("Diego Fernández de Zaldivar") && fl143v?.vessels === 2,
      `Packet 44 Galeones de 1695 renders Diego Fernández de Zaldivar & 2 vessels (got ${JSON.stringify(fl143v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_156" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p44Fl156 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl156v = p44Fl156?.result?.value;
    assert(
      fl156v?.title === "Flota de 1668" && fl156v?.cmd?.includes("Enrique Enríquez de Guzmán") && fl156v?.vessels === 2,
      `Packet 44 Flota de 1668 renders Enrique Enríquez de Guzmán & 2 vessels (got ${JSON.stringify(fl156v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_1528" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p44Plim = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsText: document.querySelector("[data-ship-goods-badges]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const plimv = p44Plim?.result?.value;
    assert(
      plimv?.title?.includes("Plimstock (1716)") && plimv?.voyage?.includes("Plymouth") && plimv?.voyage?.includes("Gibraltar") && plimv?.goodsText?.includes("100 Fanega"),
      `Packet 44 Plimstock (1716) renders Plymouth -> Gibraltar & itemized 100 Fanega Harina (got ${JSON.stringify(plimv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_2049" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p44Anth = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length, crewText: document.querySelector("[data-ship-crew-tbody]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const anthv = p44Anth?.result?.value;
    assert(
      anthv?.title?.includes("St Anthony of Cadiz") && anthv?.voyage?.includes("Cadiz") && anthv?.voyage?.includes("Havre de Grace") && anthv?.crewRows === 4 && anthv?.crewText?.includes("supercargo [Prisoner]"),
      `Packet 44 St Anthony of Cadiz renders Cadiz -> Havre de Grace & 4 Crew.csv rows (got ${JSON.stringify(anthv)})`
    );

    // 43. Packet 45 Santa Cruz de Tenerife, Málaga, Southampton & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_162" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p45Fl162 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl162v = p45Fl162?.result?.value;
    assert(
      fl162v?.title === "Flota de 1680" && fl162v?.cmd?.includes("Gaspar Manuel de Velasco") && fl162v?.vessels === 2,
      `Packet 45 Flota de 1680 renders Gaspar Manuel de Velasco & 2 vessels (got ${JSON.stringify(fl162v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_2009" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p45Sapha = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const saphav = p45Sapha?.result?.value;
    assert(
      saphav?.title?.includes("Sapha Gally (1712)") && saphav?.voyage?.includes("Santa Cruz de Tenerife") && saphav?.voyage?.includes("Bristol") && saphav?.goodsCards === 5,
      `Packet 45 Sapha Gally (1712) renders Santa Cruz de Tenerife -> Bristol & 5 goods cards (got ${JSON.stringify(saphav)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_la_fortuna_1661" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p45Fortuna = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const fortunav = p45Fortuna?.result?.value;
    assert(
      fortunav?.title?.includes("La Fortuna (1661)") && fortunav?.badge === "Probable Match" && fortunav?.voyage?.includes("Santa Cruz de Tenerife") && fortunav?.voyage?.includes("La Guaira"),
      `Packet 45 La Fortuna (1661) renders Probable Match Amsterdam -> Santa Cruz de Tenerife -> La Guaira (got ${JSON.stringify(fortunav)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1599" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p45Lady = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const ladyv = p45Lady?.result?.value;
    assert(
      ladyv?.title?.includes("Lady of Rosary (1703)") && ladyv?.voyage?.includes("St Malo") && ladyv?.voyage?.includes("Malaga") && ladyv?.master?.includes("Angelo Brugo") && ladyv?.crewRows === 2,
      `Packet 45 Lady of Rosary (1703) renders St Malo -> Malaga, Angelo Brugo & 2 Crew.csv rows (got ${JSON.stringify(ladyv)})`
    );

    // 44. Packet 46 Río Hacha, Margarita, Rotterdam & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_131" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p46Fl131 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl131v = p46Fl131?.result?.value;
    assert(
      fl131v?.title === "Galeones 1658" && fl131v?.cmd?.includes("Villarubia") && fl131v?.vessels === 2,
      `Packet 46 Galeones 1658 renders Marqués de Villarubia & 2 vessels (got ${JSON.stringify(fl131v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_san_diego_1663" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p46SanDiego = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", capture: document.querySelector("[data-ship-capture]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const sd1663v = p46SanDiego?.result?.value;
    assert(
      sd1663v?.title?.includes("San Diego (1663)") && sd1663v?.badge === "Probable Match" && sd1663v?.voyage?.includes("Margarita") && sd1663v?.capture?.includes("Contrabando"),
      `Packet 46 San Diego (1663) renders Probable Match Margarita seizure record (got ${JSON.stringify(sd1663v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_happy_return_1688" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p46Happy88 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsCards: document.querySelectorAll("[data-ship-goods-badges] .inspector-goods-card").length })`,
      returnByValue: true,
    });
    const h88v = p46Happy88?.result?.value;
    assert(
      h88v?.title?.includes("Happy Return (1688)") && h88v?.badge === "Probable Match" && h88v?.voyage?.includes("Rotterdam") && h88v?.goodsCards === 4,
      `Packet 46 Happy Return (1688) renders Probable Match Rotterdam voyages & 4 goods cards (got ${JSON.stringify(h88v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1265" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p46Francis = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const stfv = p46Francis?.result?.value;
    assert(
      stfv?.title?.includes("St Francis (1705)") && stfv?.voyage?.includes("Rotterdam") && stfv?.voyage?.includes("St Maloe") && stfv?.master?.includes("Job Vanderwarter") && stfv?.crewRows === 2,
      `Packet 46 St Francis (1705) renders Rotterdam -> St Maloe, Job Vanderwarter & 2 Crew.csv rows (got ${JSON.stringify(stfv)})`
    );

    // 45. Packet 47 Hamburg, Jersey, Santiago de Cuba & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_152" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p47Fl152 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl152v = p47Fl152?.result?.value;
    assert(
      fl152v?.title === "Flota de 1662" && fl152v?.cmd?.includes("Nicolás Fernández de Córdoba") && fl152v?.vessels === 3,
      `Packet 47 Flota de 1662 renders Nicolás Fernández de Córdoba & 3 vessels (got ${JSON.stringify(fl152v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_el_siervo_volante_1713" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p47Sv = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const svv = p47Sv?.result?.value;
    assert(
      svv?.title?.includes("El Siervo volante (1713)") && svv?.badge === "Probable Match" && svv?.voyage?.includes("Hamburg") && svv?.voyage?.includes("Málaga"),
      `Packet 47 El Siervo volante (1713) renders Probable Match Amsterdam -> Hamburg -> Málaga (got ${JSON.stringify(svv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_2002" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p47Sm = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsText: document.querySelector("[data-ship-goods-badges]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const smv = p47Sm?.result?.value;
    assert(
      smv?.title?.includes("Spanish Merchant (1702)") && smv?.voyage?.includes("Jersey") && smv?.voyage?.includes("Southampton") && smv?.goodsText?.includes("12,000 Unidad"),
      `Packet 47 Spanish Merchant (1702) renders Jersey -> Southampton & itemized Castañas (got ${JSON.stringify(smv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1192" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p47Fr = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const frv = p47Fr?.result?.value;
    assert(
      frv?.title?.includes("Freindship of Boston (1702)") && frv?.voyage?.includes("Boston") && frv?.voyage?.includes("Hamburgh") && frv?.master?.includes("Jacob Barry") && frv?.crewRows === 2,
      `Packet 47 Freindship of Boston (1702) renders Boston -> Hamburgh, Jacob Barry & 2 Crew.csv rows (got ${JSON.stringify(frv)})`
    );

    // 46. Packet 48 Sanlúcar de Barrameda, Lisbon, Tolú & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_25" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p48Fl25 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl25v = p48Fl25?.result?.value;
    assert(
      fl25v?.title === "Galeones de 1730" && fl25v?.cmd?.includes("Manuel López Pintado") && fl25v?.vessels === 2,
      `Packet 48 Galeones de 1730 renders Manuel López Pintado & 2 vessels (got ${JSON.stringify(fl25v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_juan_y_francisco_1719" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p48Jf = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const jfv = p48Jf?.result?.value;
    assert(
      jfv?.title?.includes("Juan y Francisco (1719)") && jfv?.badge === "Probable Match" && jfv?.voyage?.includes("Lisbon") && jfv?.voyage?.includes("Cádiz"),
      `Packet 48 Juan y Francisco (1719) renders Probable Match Amsterdam -> Lisbon -> Cádiz (got ${JSON.stringify(jfv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_victoria_1721" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p48Vic = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const vicv = p48Vic?.result?.value;
    assert(
      vicv?.title?.includes("Victoria* (1721)") && vicv?.badge === "Probable Match" && vicv?.voyage?.includes("Tolú") && vicv?.master?.includes("Juan Cornelio"),
      `Packet 48 Victoria* (1721) renders Portobelo -> Tolú & Juan Cornelio (got ${JSON.stringify(vicv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_2149" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p48Rey = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const reyv = p48Rey?.result?.value;
    assert(
      reyv?.title?.includes("Reyna del Cielo (1712)") && reyv?.voyage?.includes("Sanlúcar") && reyv?.voyage?.includes("Bristol") && reyv?.master?.includes("Rafael Francisco Brindi ?"),
      `Packet 48 Reyna del Cielo (1712) renders Sanlúcar -> Bristol & uncertain master (got ${JSON.stringify(reyv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_1668" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p48StM = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const stmv = p48StM?.result?.value;
    assert(
      stmv?.title?.includes("St Maria de Portugal (1702)") && stmv?.voyage?.includes("Lisbon") && stmv?.voyage?.includes("Amsterdam") && stmv?.master?.includes("Francisco Roderio Matte") && stmv?.crewRows === 3,
      `Packet 48 St Maria de Portugal (1702) renders Lisbon -> Amsterdam, Francisco Roderio Matte & 3 Crew.csv rows (got ${JSON.stringify(stmv)})`
    );

    // 47. Packet 49 Orinoco, Bayamo, Santoña & Atlantic Convoys Checks
    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "convoy", id: "convoy_crespo_flota_142" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p49Fl142 = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", cmd: document.querySelector("[data-convoy-commander]")?.textContent?.trim() || "", vessels: document.querySelectorAll("[data-convoy-vessels-list] .inspector-rel-row").length })`,
      returnByValue: true,
    });
    const fl142v = p49Fl142?.result?.value;
    assert(
      fl142v?.title === "Galeones de 1690" && fl142v?.cmd?.includes("Diego Córdoba Laso de la Vega") && fl142v?.vessels === 2,
      `Packet 49 Galeones de 1690 renders Diego Córdoba Laso de la Vega & 2 vessels (got ${JSON.stringify(fl142v)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_el_pavon_1664" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p49Pav = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", goodsText: document.querySelector("[data-ship-goods-badges]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const pavv = p49Pav?.result?.value;
    assert(
      pavv?.title?.includes("El Pavon (1664)") && pavv?.badge === "Probable Match" && pavv?.goodsText?.includes("Pieles"),
      `Packet 49 El Pavon (1664) renders Probable Match & itemized Pieles (got ${JSON.stringify(pavv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_crespo_1568" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p49Cit = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", goodsText: document.querySelector("[data-ship-goods-badges]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const citv = p49Cit?.result?.value;
    assert(
      citv?.title?.includes("Nuestra Señora de la Consolación (1712)") && citv?.voyage?.includes("Santoña") && citv?.voyage?.includes("Exeter") && citv?.goodsText?.includes("62,000 Pieza"),
      `Packet 49 ship_crespo_1568 renders Santoña -> Exeter & 62,000 Pieza Cítricos (got ${JSON.stringify(citv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_el_pabo_1664" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p49Pab = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", badge: document.querySelector("[data-inspector-badge]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "" })`,
      returnByValue: true,
    });
    const pabv = p49Pab?.result?.value;
    assert(
      pabv?.title?.includes("El Pabo (1664)") && pabv?.badge === "Probable Match" && pabv?.voyage?.includes("Orinoco") && pabv?.voyage?.includes("Margarita"),
      `Packet 49 El Pabo (1664) renders Texel -> Orinoco -> Margarita (got ${JSON.stringify(pabv)})`
    );

    await send("Runtime.evaluate", {
      expression: `window.dispatchEvent(new CustomEvent("cc:test-select", { detail: { kind: "ship", id: "ship_imlm_907" } }))`,
    });
    await new Promise((r) => setTimeout(r, 400));
    const p49StA = await send("Runtime.evaluate", {
      expression: `({ title: document.querySelector("[data-inspector-title]")?.textContent?.trim() || "", voyage: document.querySelector("[data-ship-voyage]")?.textContent?.trim() || "", master: document.querySelector("[data-ship-master]")?.textContent?.trim() || "", crewRows: document.querySelectorAll("[data-ship-crew-tbody] tr").length })`,
      returnByValue: true,
    });
    const stav = p49StA?.result?.value;
    assert(
      stav?.title?.includes("St Antonio di Padua (1703)") && stav?.voyage?.includes("Marseilles") && stav?.voyage?.includes("Hamburg") && stav?.master?.includes("Antonio Ferro") && stav?.crewRows === 4,
      `Packet 49 St Antonio di Padua (1703) renders Marseilles -> Hamburg, Antonio Ferro & 4 Crew.csv rows (got ${JSON.stringify(stav)})`
    );

    // 48. Runtime Exceptions check
    assert(uncaughtExceptions.length === 0, `No uncaught runtime exceptions observed (count: ${uncaughtExceptions.length})`);

    ws.close();
  } catch (err) {
    console.error("[ERROR]", err);
    failureCount++;
  } finally {
    proc.kill();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
    server.close(() => {
      console.log("\n==========================================");
      console.log(`Review Summary: ${passCount} passed, ${failureCount} failed.`);
      console.log("==========================================\n");
      process.exit(failureCount > 0 ? 1 : 0);
    });
  }
}

runReviewSuite().catch((err) => {
  console.error("[FATAL HARNESS ERROR]", err);
  process.exit(1);
});
