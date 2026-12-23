// Also works if the settings database or main React bundle could not load.
const systemDark = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  let dark = systemDark.matches;
  try {
    const choice = localStorage.getItem("theme");
    if (choice === "light" || choice === "dark") dark = choice === "dark";
  } catch {
    // System colors are available even if profile storage is inaccessible.
  }
  const skin = dark ? "dark" : "light";
  document.documentElement.dataset.skin = skin;
  document.querySelector("meta[name=color-scheme]").content = skin;
}
applyTheme();
systemDark.addEventListener("change", applyTheme);
for (const control of document.querySelectorAll("[data-close]"))
  control.addEventListener("click", () => window.close());
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") window.close();
});
document.getElementById("message").textContent = decodeURIComponent(
  location.hash.slice(1),
);
