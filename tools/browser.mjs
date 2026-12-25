// tools/browser.mjs — the browser the gates and probes draw in.
//
// By default headless Chrome renders WebGL on the CPU, which works anywhere,
// the battery runner included. SM_GPU=1 asks for a real GPU through Mesa's D3D12
// driver under WSL: faster, and the only way to read a real frame time. SM_GPU_NAME
// picks the adapter (default "3090"); a run that lands on anything else stops,
// because the other cards of that machine have their own work.

export async function launchBrowser(chromium, options = {}) {
  if (process.env.SM_GPU !== "1") return chromium.launch(options);
  const name = process.env.SM_GPU_NAME ?? "3090";
  const browser = await chromium.launch({
    ...options,
    args: ["--use-gl=angle", "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"],
    // The display is needed headless too: Mesa reaches the GPU through it.
    env: { ...process.env, DISPLAY: ":0", GALLIUM_DRIVER: "d3d12", MESA_D3D12_DEFAULT_ADAPTER_NAME: name },
  });
  const page = await browser.newPage();
  const renderer = await rendererName(page);
  await page.close();
  console.log(`WebGL renderer: ${renderer}`);
  if (!renderer.includes(name)) {
    await browser.close();
    throw new Error(`SM_GPU=1 asked for "${name}" and got "${renderer}"`);
  }
  return browser;
}

export function rendererName(page) {
  return page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "no WebGL";
  });
}
