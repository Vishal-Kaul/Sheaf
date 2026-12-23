// The words of the note shown on the tab that was just saved.
// `detail` is the whole second line, "name — Category · Sub"; `name` and `filed` are its
// two halves, so a long name can be cut short and the category still be read.
// Returns null when nothing was saved.
export function toastFor(status, record) {
  if (status !== "saved" && status !== "exists") return null;
  const filed = [record?.category, record?.subcategory].filter(Boolean).join(" · ");
  const name = record?.name || "";
  const detail = [name, filed].filter(Boolean).join(" — ");
  return { title: status === "saved" ? "Saved" : "Already saved", detail, name, filed };
}
