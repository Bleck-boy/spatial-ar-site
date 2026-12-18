// Shows the model that ?model=<id> names, if models.json lists that id.

const root = document.documentElement;
const heading = document.querySelector("#name");
const stage = document.querySelector("#stage");
const message = document.querySelector("#message");
const arPrompt = document.querySelector("#ar-prompt");
const openARButton = document.querySelector("#open-ar");
const arButton = document.querySelector("#ar-button-template");
const menu = document.querySelector("#menu");
const menuTitle = document.querySelector("#menu-title");
const info = document.querySelector("#info");
const infoPages = document.querySelector("#info-pages");
const infoNext = document.querySelector("#info-next");
const infoDone = document.querySelector("#info-done");
const infoCount = document.querySelector("#info-count");
const switches = document.querySelectorAll(".language-switch");
const menuLanguage = document.querySelector(".menu-language");

// A layer is a JSON file that holds only what differs from the base look in style.css.
// Its format is written down in docs/layer.md. The page reads only the version it knows.
// Each field has a check, and a field that fails it is left out, so the base stays.
// tests/test_config.py checks the layer files with the same rules.
const LAYER_VERSION = 2;
// model-viewer 4.3.1 starts the camera at 105% of the distance that frames the model.
// Its closest camera is about 57% of it, so it would cut a zoom above about 1.84 without a sound.
// Its farthest camera is the start, so a zoom below 1 would do nothing.
const START_DISTANCE = 105;
const ZOOM = { min: 1, max: 1.8 };
const isColour = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
// A layer's own page for the info card: a title and a text, each visitor text, and nothing else.
const isInfoPage = (value) =>
  isObject(value) &&
  Object.keys(value).length === 2 &&
  isVisitorText(value.title) &&
  isVisitorText(value.text);
const LAYER_FIELDS = {
  title: (value) => isVisitorText(value),
  sky: isColour,
  accent: isColour,
  menuOpacity: (value) => typeof value === "number" && value >= 0 && value <= 1,
  zoom: (value) => typeof value === "number" && value >= ZOOM.min && value <= ZOOM.max,
  info: (value) => Array.isArray(value) && value.every(isInfoPage),
};
// Any other field whose name is an id turns on the add-on of that name: addons/<name>/addon.js
// in the site's folder, with the field's value. The export adds an add-on's folder only to a use
// whose layer names it, so the page never knows which add-ons exist. docs/addon.md says more.
const ADDONS_FOLDER = "addons/";

// The model list's format is written down in docs/model-list.md. The page reads only the
// version it knows, and leaves out a model, a field or an AR setting that breaks its rule.
// tests/test_config.py checks models.json with the same rules.
const MODEL_LIST_VERSION = 1;
const isText = (value) => typeof value === "string" && value.trim() !== "";
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
// Visitor text is one text for every language, or an object of language codes to text.
// A code is an ISO 639 code in lowercase, as BCP 47 uses it, and the object needs the fallback.
const FALLBACK_LANGUAGE = "en";
const LANGUAGE_CODE = /^[a-z]{2,3}$/;
const isVisitorText = (value) =>
  isText(value) ||
  (isObject(value) &&
    Object.hasOwn(value, FALLBACK_LANGUAGE) &&
    Object.entries(value).every(([code, text]) => LANGUAGE_CODE.test(code) && isText(text)));
// The page's language, or the fallback for a text that hasn't one.
const shownText = (value) =>
  typeof value === "string" ? value : Object.hasOwn(value, language) ? value[language] : value.en;
// Lowercase letters and digits, with single hyphens between them: prepare_model.py's ID.
const isId = (value) => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const isSiteFile = (value) => siteUrl(value) !== null;
// Each mode needs its own prompt text in the language files, and askBeforeAR() tells only
// these apart.
const AR_MODES = ["scene-viewer", "quick-look"];
// model-viewer 4.3.1 raises a smaller texture size to 16. The model spec allows 2048 at most.
const USDZ_TEXTURE = { min: 16, max: 2048 };
const MODEL_LIST_FIELDS = {
  default: isId,
  layer: isSiteFile,
  ar: isObject,
};
const MODEL_FIELDS = {
  id: isId,
  name: isVisitorText,
  file: (value) => isSiteFile(value) && value.endsWith(".glb"),
  alt: isVisitorText,
  layer: isSiteFile,
  ar: isObject,
};
const REQUIRED_MODEL_FIELDS = ["id", "name", "file", "alt"];
// model-viewer 4.3.1 reads these four. Each becomes an "ar-" attribute.
const AR_FIELDS = {
  modes: (value) => {
    if (typeof value !== "string") return false;
    const modes = value.split(" ");
    return modes.every((mode) => AR_MODES.includes(mode)) && new Set(modes).size === modes.length;
  },
  scale: (value) => value === "auto" || value === "fixed",
  placement: (value) => value === "floor" || value === "wall",
  "usdz-max-texture-size": (value) =>
    value === "auto" ||
    (typeof value === "string" &&
      /^[1-9][0-9]*$/.test(value) &&
      +value >= USDZ_TEXTURE.min &&
      +value <= USDZ_TEXTURE.max),
};

// A language file holds the page's text by key, as docs/language.md says. The page reads only
// the version it knows. lang/en.json has every key, and tests/test_config.py checks the files.
const LANGUAGE_VERSION = 1;
// The text for each state of the page. Loading and ready have none.
const MESSAGES = { "not-found": "error.notFound", error: "error.load" };
// model-viewer tells a screen reader how to turn the model, and which side the camera shows.
// Its a11y attribute takes these texts by model-viewer 4.3.1's names, so they follow the page's
// language too. Check the names again for a new version.
const VIEWER_TEXT = {
  "interaction-prompt": "viewer.prompt",
  "upper-front": "viewer.upperFront",
  "upper-right": "viewer.upperRight",
  "upper-back": "viewer.upperBack",
  "upper-left": "viewer.upperLeft",
  front: "viewer.front",
  right: "viewer.right",
  back: "viewer.back",
  left: "viewer.left",
  "lower-front": "viewer.lowerFront",
  "lower-right": "viewer.lowerRight",
  "lower-back": "viewer.lowerBack",
  "lower-left": "viewer.lowerLeft",
};

// The text the page shows, by key. A Map, so a key can never reach an object's own properties.
let strings = new Map();
// The English text, for any key another language lacks.
let english = new Map();
// Up to this many languages, the switch is a row of buttons. More become a list.
const SWITCH_BUTTONS = 3;
// The page's language, and the site's languages by code with their own names.
let language = FALLBACK_LANGUAGE;
let languages = new Map();
// What the page shows, so a new language can name it again.
// layerPages holds each of the layer's pages with the elements that show its title and text.
const shown = { model: null, layer: {}, viewer: null, infoPage: 0, layerPages: [] };
// The add-ons that started, by name. A new language loads their text too.
const startedAddons = [];
// The page's own text by language, once loaded, so showing the add-ons' text doesn't load it again.
const pageTexts = new Map();

// Returns the text for a key. The text goes into the page as text, never as HTML.
function text(key) {
  return strings.get(key) ?? "";
}

// Returns the fields of an object that pass their checks, and logs the rest.
function checkedFields(object, fields, where) {
  const checked = {};
  for (const [key, value] of Object.entries(object)) {
    if (Object.hasOwn(fields, key) && fields[key](value)) {
      checked[key] = value;
    } else {
      console.warn(`${where}: "${key}" is left out: it's unknown or its value isn't allowed`);
    }
  }
  return checked;
}

// Returns the AR settings that pass their checks.
function checkedAR(ar, where) {
  return ar === undefined ? {} : checkedFields(ar, AR_FIELDS, `${where}'s AR`);
}

// Returns the model list with only what passes its rules, or throws if the page can't use it.
// A model that breaks a rule is left out, so its id gives "Model not found".
function checkedModelList(list) {
  if (!isObject(list) || list.version !== MODEL_LIST_VERSION || !Array.isArray(list.models)) {
    throw new Error(`models.json isn't version ${MODEL_LIST_VERSION} with a list of models`);
  }
  const { version, models, ...rest } = list;
  const top = checkedFields(rest, MODEL_LIST_FIELDS, "models.json");
  const topAR = checkedAR(top.ar, "models.json");
  const checked = [];
  for (const [index, model] of models.entries()) {
    const where = `models.json's model ${index}`;
    if (!isObject(model)) {
      console.error(`${where} is left out: it isn't an object`);
      continue;
    }
    const fields = checkedFields(model, MODEL_FIELDS, where);
    const ar = { ...topAR, ...checkedAR(fields.ar, where) };
    const missing = REQUIRED_MODEL_FIELDS.filter((key) => !(key in fields));
    if (!("modes" in ar)) missing.push("AR modes");
    if (missing.length) {
      console.error(`${where} is left out: it has no allowed ${missing.join(", ")}`);
      continue;
    }
    if (checked.some((other) => other.id === fields.id)) {
      console.error(`${where} is left out: an earlier model has its id`);
      continue;
    }
    checked.push({ ...fields, ar });
  }
  return { ...top, models: checked };
}

// The message for the state, if it has one, in the middle of the 3D area.
function show(state) {
  root.dataset.state = state;
  message.textContent = Object.hasOwn(MESSAGES, state) ? text(MESSAGES[state]) : "";
}

// Loads a language file and returns its text, or throws if the page can't use the file.
// A text that's blank, or isn't text, is left out and logged. An add-on's files are in its folder.
async function loadLanguage(code, folder = "") {
  const file = `${folder}lang/${code}.json`;
  const url = siteUrl(file);
  if (!LANGUAGE_CODE.test(code) || !url) throw new Error(`"${code}" isn't a language code`);
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${file}: status ${response.status}`);
  const language = await response.json();
  if (!isObject(language) || language.version !== LANGUAGE_VERSION || !isObject(language.text)) {
    throw new Error(`${file} isn't version ${LANGUAGE_VERSION} with its text`);
  }
  const loaded = new Map();
  for (const [key, value] of Object.entries(language.text)) {
    if (isText(value)) loaded.set(key, value);
    else console.warn(`${file}: "${key}" is left out: it's blank or isn't text`);
  }
  if (!loaded.size) throw new Error(`${file} has no text`);
  return loaded;
}

// Returns an add-on's own text in a language: only the keys that start with its name and a dot,
// so an add-on can never change the page's text.
async function loadAddonText(name, code) {
  const folder = `${ADDONS_FOLDER}${name}/`;
  return [...(await loadLanguage(code, folder))].filter(([key]) => {
    const own = key.startsWith(`${name}.`);
    if (!own) {
      const file = `${folder}lang/${code}.json`;
      console.warn(`${file}: "${key}" is left out: it doesn't start with "${name}."`);
    }
    return own;
  });
}

// Returns the started add-ons' text in a language. Without its file, an add-on's keys show their
// English text.
async function loadAddonsText(code) {
  const texts = await Promise.all(startedAddons.map((name) => loadAddonText(name, code)
    .catch((error) => {
      console.error(`The add-on ${name} has no text in ${code}: ${error}`);
      return [];
    })));
  return texts.flat();
}

// Returns the site's languages from lang/languages.json, by code with their own names.
// A list the page can't use gives only English, and a code that breaks its rule is left out,
// so it can never name another file.
async function loadLanguageList() {
  const file = "lang/languages.json";
  try {
    const response = await fetch(file, { cache: "no-cache" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const list = await response.json();
    if (!isObject(list) || list.version !== LANGUAGE_VERSION || !isObject(list.languages)) {
      throw new Error(`it isn't version ${LANGUAGE_VERSION} with its languages`);
    }
    const listed = new Map();
    for (const [code, name] of Object.entries(list.languages)) {
      if (LANGUAGE_CODE.test(code) && isText(name)) listed.set(code, name);
      else console.warn(`${file}: "${code}" is left out: its code or its name breaks the rule`);
    }
    return listed;
  } catch (error) {
    console.error(`${file} couldn't be used, so the page is in English: ${error}`);
    return new Map();
  }
}

// Returns the first of the phone's languages that the site has, or English.
// It's read on each open and never stored. The link never picks it.
function phoneLanguage() {
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    if (typeof tag !== "string") continue;
    // "sv-SE" is Swedish as spoken in Sweden: the language is the part before the first hyphen.
    const code = tag.split("-")[0].toLowerCase();
    if (languages.has(code)) return code;
  }
  return FALLBACK_LANGUAGE;
}

// Shows the whole page in a language. A key it lacks shows the English text.
async function setLanguage(code) {
  let chosen = new Map();
  if (code !== FALLBACK_LANGUAGE) {
    try {
      const [page, addons] = await Promise.all([pageTexts.get(code) ?? loadLanguage(code),
        loadAddonsText(code)]);
      pageTexts.set(code, page);
      chosen = new Map([...page, ...addons]);
      const missing = [...english.keys()].filter((key) => !chosen.has(key));
      if (missing.length) console.warn(`The ${code} text has no ${missing.join(", ")}`);
    } catch (error) {
      console.error(`lang/${code}.json couldn't be used, so the page is in English: ${error}`);
      code = FALLBACK_LANGUAGE;
    }
  }
  strings = new Map([...english, ...chosen]);
  language = code;
  root.lang = code;
  showText();
}

// Puts the text into every element that names a key, the names and the state's message.
function showText() {
  for (const element of document.querySelectorAll("[data-text]")) {
    element.textContent = text(element.dataset.text);
  }
  for (const element of document.querySelectorAll("[data-label]")) {
    element.setAttribute("aria-label", text(element.dataset.label));
  }
  const { model, layer, viewer } = shown;
  if (layer.title) menuTitle.textContent = shownText(layer.title);
  // Without a model or a layer's title, index.html's name stays.
  if (model) setName(shownText(model.name));
  else if (layer.title) setName(shownText(layer.title));
  if (viewer) {
    viewer.setAttribute("alt", shownText(model.alt));
    const spoken = Object.entries(VIEWER_TEXT).map(([name, key]) => [name, text(key)]);
    viewer.setAttribute("a11y", JSON.stringify(Object.fromEntries(spoken)));
  }
  for (const { page, title, body } of shown.layerPages) {
    title.textContent = shownText(page.title);
    body.textContent = shownText(page.text);
  }
  if (root.dataset.state) show(root.dataset.state);
  showInfoCount();
  for (const button of document.querySelectorAll("[data-language]")) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
  for (const list of document.querySelectorAll(".language-switch select")) list.value = language;
}

// Fills the language switches on the info card and in the menu. Up to SWITCH_BUTTONS languages
// get a button each with the code in capitals, as EN | SV. More get a list with each language's
// own name. A change shows the whole page in that language at once, and nothing is stored.
function setUpSwitches() {
  if (languages.size < 2) return;
  for (const place of switches) {
    if (languages.size <= SWITCH_BUTTONS) {
      for (const [code, name] of languages) {
        const button = document.createElement("button");
        button.type = "button";
        button.lang = code;
        button.dataset.language = code;
        button.textContent = code.toUpperCase();
        button.setAttribute("aria-label", name);
        button.addEventListener("click", () => setLanguage(code));
        place.append(button);
      }
    } else {
      const list = document.createElement("select");
      list.dataset.label = "menu.language";
      for (const [code, name] of languages) {
        const option = document.createElement("option");
        option.value = code;
        option.lang = code;
        option.textContent = name;
        list.append(option);
      }
      list.addEventListener("change", () => setLanguage(list.value));
      place.append(list);
    }
    place.hidden = false;
  }
  menuLanguage.hidden = false;
}

// The heading is for screen readers. Without a model or a layer's title, index.html's name stays.
function setName(name) {
  heading.textContent = name;
  document.title = name;
}

// The info card shows one page at a time. The others keep their place, so the card is the
// same size on every page and its buttons never move. On the last page, Next's place stays
// empty and Got it is the filled button.
function showInfoPage(index) {
  const pages = [...infoPages.children];
  shown.infoPage = Math.max(0, Math.min(index, pages.length - 1));
  for (const [number, page] of pages.entries()) {
    page.classList.toggle("current", number === shown.infoPage);
    page.inert = number !== shown.infoPage;
  }
  const last = shown.infoPage === pages.length - 1;
  const nextHadFocus = document.activeElement === infoNext;
  infoNext.classList.toggle("gone", last);
  infoNext.inert = last;
  infoDone.classList.toggle("filled", last);
  if (last && nextHadFocus) infoDone.focus();
  showInfoCount();
}

// "1 of 3", from the language's text, so any number of pages works.
function showInfoCount() {
  infoCount.textContent = text("info.count")
    .replace("{page}", String(shown.infoPage + 1))
    .replace("{pages}", String(infoPages.children.length));
}

// Opens the info card on its first page. Got it and Esc close it. A tap on the dimmed page
// doesn't, so nobody skips a page by accident. It's part of the base: a layer can't hide it.
function openInfo() {
  showInfoPage(0);
  info.showModal();
}

function setUpInfo() {
  infoNext.addEventListener("click", () => showInfoPage(shown.infoPage + 1));
  infoDone.addEventListener("click", () => info.close());
  document.querySelector("#menu-info").addEventListener("click", () => {
    menu.close();
    openInfo();
  });
}

// "..." opens the menu. A tap on its handle or above it closes it, and so does Esc.
// While it's open, style.css hides the buttons on the page.
function setUpMenu() {
  document.querySelector("#menu-button").addEventListener("click", () => {
    menu.showModal();
    root.dataset.menu = "open";
  });
  menu.addEventListener("close", () => delete root.dataset.menu);
  document.querySelector("#menu-handle").addEventListener("click", () => menu.close());
  // The menu's content fills it, so a tap on the menu itself was on the backdrop above it.
  menu.addEventListener("click", (event) => {
    if (event.target === menu) menu.close();
  });
}

// Only an exact id from the checked list counts, so a link can't bring its own address.
function findModel(config, query) {
  const id = query.has("model") ? query.get("model") : config.default;
  return config.models.find((model) => model.id === id);
}

// Returns the full address of a file, or null if it's outside the site's folder.
function siteUrl(file) {
  if (typeof file !== "string") return null;
  const folder = new URL(".", document.baseURI).href;
  const url = new URL(file, folder).href;
  return url.startsWith(folder) ? url : null;
}

// Returns the base fields of a layer file that pass their checks, and the add-ons it names with
// their values. Without a file, or if it can't be read, the page keeps the base look and starts
// no add-on: the model matters more than the look.
async function loadLayer(file) {
  const base = { fields: {}, addons: new Map() };
  if (file === undefined) return base;
  const url = siteUrl(file);
  if (!url) {
    console.error("The layer isn't a file in the site's folder, so the base look stays");
    return base;
  }
  let layer;
  try {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    layer = await response.json();
  } catch (error) {
    console.error(`The layer couldn't be loaded, so the base look stays: ${error}`);
    return base;
  }
  if (!isObject(layer)) return base;
  // Another version may mean something else by the same field, so none of it is used.
  if (layer.version !== LAYER_VERSION) {
    console.error(`The layer isn't version ${LAYER_VERSION}, so the base look stays`);
    return base;
  }
  // A field the base doesn't know may name an add-on, if it's an id. The rest are base fields.
  // Object.fromEntries keeps "__proto__" a field, which an assignment wouldn't.
  const fields = [];
  for (const [key, value] of Object.entries(layer)) {
    if (key === "version") continue;
    if (!Object.hasOwn(LAYER_FIELDS, key) && isId(key)) base.addons.set(key, value);
    else fields.push([key, value]);
  }
  return {
    fields: checkedFields(Object.fromEntries(fields), LAYER_FIELDS, "The layer"),
    addons: base.addons,
  };
}

// Starts each add-on the layer names, from its folder in the site. Without its English text it
// doesn't start, since the page couldn't name what it makes. One that can't start is left out
// and logged, and the model still loads.
async function startAddons(addons) {
  for (const [name, value] of addons) {
    try {
      // Its text keys start with its name, so a name that the page's own keys start with
      // could change them.
      if ([...english.keys()].some((key) => key.startsWith(`${name}.`))) {
        throw new Error("the page's own text keys start with its name");
      }
      const addon = await import(siteUrl(`${ADDONS_FOLDER}${name}/addon.js`));
      if (!addon.check(value)) throw new Error("its value isn't allowed");
      const own = await loadAddonText(name, FALLBACK_LANGUAGE);
      if (!own.length) throw new Error("it has no English text of its own");
      await addon.start(value);
      for (const [key, text] of own) english.set(key, text);
      startedAddons.push(name);
    } catch (error) {
      console.error(`The layer's "${name}" is left out: the add-on didn't start: ${error}`);
    }
  }
  // Shows the add-ons' text in the page's language.
  if (startedAddons.length) await setLanguage(language);
}

// The colours become CSS variables, which style.css uses. The title shows above the menu's list.
function applyLayer(layer) {
  if (layer.sky) root.style.setProperty("--sky", layer.sky);
  if (layer.accent) root.style.setProperty("--accent", layer.accent);
  if ("menuOpacity" in layer) root.style.setProperty("--menu-opacity", String(layer.menuOpacity));
  // showText() puts in the title and the pages' text, in the page's language.
  shown.layer = layer;
  if (layer.title) menuTitle.hidden = false;
  for (const page of layer.info ?? []) addInfoPage(page);
}

// Adds a layer's page to the info card, after the base pages.
function addInfoPage(page) {
  const section = document.createElement("section");
  const title = document.createElement("h3");
  const body = document.createElement("p");
  section.className = "info-page";
  body.className = "layer-text";
  section.append(title, body);
  infoPages.append(section);
  shown.layerPages.push({ page, title, body });
}

function createViewer(model, src, layer) {
  const viewer = document.createElement("model-viewer");
  // Only the checked AR settings, so the list can never set src or ios-src.
  for (const [key, value] of Object.entries(model.ar)) {
    viewer.setAttribute(`ar-${key}`, value);
  }
  viewer.setAttribute("ar", "");
  viewer.setAttribute("camera-controls", "");
  // "auto" keeps model-viewer's own angles. A shorter distance makes the model bigger.
  if (layer.zoom) {
    const distance = +(START_DISTANCE / layer.zoom).toFixed(2);
    viewer.setAttribute("camera-orbit", `auto auto ${distance}%`);
  }
  viewer.setAttribute("alt", shownText(model.alt));
  viewer.setAttribute("src", src);
  // In the "ar-button" slot, model-viewer shows our button only where AR can start,
  // and a tap on it calls activateAR(), as its own button does.
  viewer.append(arButton.content.cloneNode(true));
  return viewer;
}

// model-viewer only starts AR through activateAR(), and its AR button calls it too.
// Replacing it on the viewer means that nothing starts AR before a tap on Open AR.
function askBeforeAR(viewer) {
  // Safari's way to check for Apple's AR viewer. model-viewer checks this too.
  const hasQuickLook = document.createElement("a").relList.supports("ar");
  const mode = hasQuickLook ? "quick-look" : "scene-viewer";
  for (const paragraph of arPrompt.querySelectorAll("[data-ar-mode]")) {
    paragraph.hidden = paragraph.dataset.arMode !== mode;
  }

  const startAR = viewer.activateAR;
  viewer.activateAR = () => arPrompt.showModal();
  // Call it directly from the tap, or the browser may ignore it.
  openARButton.addEventListener("click", () => startAR.call(viewer));
}

async function start() {
  // "no-cache" checks for a newer file each time, so a changed config shows at once.
  // Without the English text the page can't explain AR, so nothing loads.
  let response;
  [english, languages, response] = await Promise.all([
    loadLanguage(FALLBACK_LANGUAGE),
    loadLanguageList(),
    fetch("models.json", { cache: "no-cache" }),
  ]);
  setUpSwitches();
  await setLanguage(phoneLanguage());
  if (!response.ok) throw new Error(`models.json: status ${response.status}`);
  const config = checkedModelList(await response.json());

  const model = findModel(config, new URLSearchParams(location.search));
  // A model's own layer replaces the one for every model. The link never picks one.
  const { fields: layer, addons } = await loadLayer(model?.layer ?? config.layer);
  applyLayer(layer);
  // On every open, while the model loads. Nothing is stored, so it shows each time.
  openInfo();
  // While the model loads too, since the model matters more. The page is ready once both are.
  const addonsStarted = startAddons(addons);
  if (!model) {
    await addonsStarted;
    // The layer's title names the page. Never show the id from the link: it could be anyone's text.
    show("not-found");
    showText();
    return;
  }

  const src = siteUrl(model.file);
  if (!src) throw new Error(`"${model.id}" points outside the site's folder`);

  const viewer = createViewer(model, src, layer);
  Object.assign(shown, { model, viewer });
  askBeforeAR(viewer);
  viewer.addEventListener("load", () => addonsStarted.then(() => show("ready")));
  viewer.addEventListener("error", () => show("error"));
  show("loading");
  stage.append(viewer);
  // The AR button is in the viewer now, and the page takes the model's name.
  showText();
}

setUpMenu();
setUpInfo();
start().catch((error) => {
  console.error(error);
  show("error");
});
