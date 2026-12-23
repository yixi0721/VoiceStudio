document.querySelector("meta[name=color-scheme]").content =
  localStorage.getItem("theme") || "light dark";
