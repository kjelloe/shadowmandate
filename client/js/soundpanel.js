// client/js/soundpanel.js — the sound settings in City Info (CF-5, S12). Built once and
// only relabelled: a control that is replaced under the finger never gets its click.

const SWITCHES = [["on", "settings.soundOn", "settings.soundOff"], ["quiet", "settings.quietOn", "settings.quietOff"], ["music", "settings.musicOn", "settings.musicOff"]];
const SLIDERS = [["master", "settings.volume"], ["ambience", "settings.volumeCity"], ["effects", "settings.volumeStreet"], ["interface", "settings.volumeMenus"]];

export function buildSoundPanel(host, { t, get, set }) {
  const doc = host.ownerDocument, make = (tag, into) => into.appendChild(doc.createElement(tag));
  const buttons = SWITCHES.map(([name, on, off]) => {
    const b = make("button", host);
    b.type = "button"; b.dataset.sound = name;
    b.addEventListener("click", () => { set({ [name]: !get()[name] }); label(); });
    return () => {
      b.textContent = t(get()[name] ? on : off);
      b.setAttribute("aria-pressed", String(get()[name]));
      b.hidden = name !== "on" && !get().on;
    };
  });
  const rows = SLIDERS.map(([name, key]) => {
    const row = make("label", host), text = make("span", row), slider = make("input", row);
    text.textContent = t(key);
    Object.assign(slider, { type: "range", min: "0", max: "1", step: "0.05" });
    slider.dataset.sound = name;
    slider.value = String(get()[name]);
    slider.addEventListener("input", () => set({ [name]: Number(slider.value) }));
    return () => { row.hidden = !get().on; };
  });
  function label() { for (const f of [...buttons, ...rows]) f(); }
  label();
  return label;                          // for a change that came from elsewhere
}
