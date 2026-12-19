(() => {
  const current = new URL(location.href);
  const entryKey = "zungara.entry.seen.v1";
  if (current.searchParams.get("demo") === "1") {
    try {
      sessionStorage.setItem(entryKey, "1");
    } catch { /* The selected mode can still open in this tab. */ }
    return;
  }
  try {
    if (sessionStorage.getItem(entryKey) === "1") return;
  } catch {
    // The entry links also allow opening a mode when session storage is unavailable.
  }
  location.replace(new URL("./index.html", current));
})();
