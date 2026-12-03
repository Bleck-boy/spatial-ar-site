// Shows the model that ?model=<id> names, if models.json lists that id.

const heading = document.querySelector("#name");
const stage = document.querySelector("#stage");
const message = document.querySelector("#message");
const arPrompt = document.querySelector("#ar-prompt");
const openARButton = document.querySelector("#open-ar");

function show(state, text = "") {
  document.documentElement.dataset.state = state;
  message.textContent = text;
}

// Only an exact id from models.json counts, so a link can't bring its own address.
function findModel(config, query) {
  const id = query.has("model") ? query.get("model") : config.default;
  return config.models.find((model) => model.id === id);
}

// Returns the full address of a file, or null if it's outside the site's folder.
function siteUrl(file) {
  const folder = new URL(".", document.baseURI).href;
  const url = new URL(file, folder).href;
  return url.startsWith(folder) ? url : null;
}

function createViewer(config, model, src) {
  const viewer = document.createElement("model-viewer");
  // The "ar-" prefix lets the config set any AR option, but never src or ios-src.
  for (const [key, value] of Object.entries({ ...config.ar, ...model.ar })) {
    viewer.setAttribute(`ar-${key}`, value);
  }
  viewer.setAttribute("ar", "");
  viewer.setAttribute("camera-controls", "");
  viewer.setAttribute("alt", model.alt);
  viewer.setAttribute("src", src);
  return viewer;
}

// model-viewer only starts AR through activateAR(), and its AR button calls it too.
// Replacing it on the viewer means that nothing starts AR before a tap on Open AR.
function askBeforeAR(viewer) {
  // Safari's way to check for Apple's AR viewer. model-viewer checks this too.
  const hasQuickLook = document.createElement("a").relList.supports("ar");
  const mode = hasQuickLook ? "quick-look" : "scene-viewer";
  for (const text of arPrompt.querySelectorAll("[data-ar-mode]")) {
    text.hidden = text.dataset.arMode !== mode;
  }

  const startAR = viewer.activateAR;
  viewer.activateAR = () => arPrompt.showModal();
  // Call it directly from the tap, or the browser may ignore it.
  openARButton.addEventListener("click", () => startAR.call(viewer));
}

async function start() {
  // "no-cache" checks for a newer file each time, so a changed config shows at once.
  const response = await fetch("models.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`models.json: status ${response.status}`);
  const config = await response.json();

  const model = findModel(config, new URLSearchParams(location.search));
  if (!model) {
    // Never show the id from the link: it could be anyone's text.
    show("not-found", "Model not found");
    return;
  }

  const src = siteUrl(model.file);
  if (!src) throw new Error(`"${model.id}" points outside the site's folder`);

  const viewer = createViewer(config, model, src);
  askBeforeAR(viewer);
  viewer.addEventListener("load", () => show("ready"));
  viewer.addEventListener("error", () => show("error", "The model couldn't be loaded"));
  heading.textContent = model.name;
  document.title = model.name;
  show("loading");
  stage.append(viewer);
}

start().catch((error) => {
  console.error(error);
  show("error", "The model couldn't be loaded");
});
