// Thème de l'affichage : « auto » suit le réglage du téléphone, sinon clair ou sombre.
export type Theme = "auto" | "clair" | "sombre";

const CLE = "nova-theme";

/** Lancé avant l'affichage de la page, pour éviter un éclair blanc en mode sombre. */
export const SCRIPT_THEME = `(function(){try{var t=localStorage.getItem("${CLE}")||"auto";var s=t==="sombre"||(t==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("sombre",s)}catch(e){}})()`;

export function lireTheme(): Theme {
  try {
    const t = localStorage.getItem(CLE);
    return t === "clair" || t === "sombre" ? t : "auto";
  } catch {
    return "auto";
  }
}

export function appliquerTheme(t: Theme) {
  const sombre = t === "sombre" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("sombre", sombre);
}

export function choisirTheme(t: Theme) {
  try {
    localStorage.setItem(CLE, t);
  } catch {}
  appliquerTheme(t);
}

/** En mode auto, suit le téléphone quand il passe de clair à sombre. */
export function suivreTelephone(): () => void {
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const maj = () => lireTheme() === "auto" && appliquerTheme("auto");
  mq.addEventListener("change", maj);
  return () => mq.removeEventListener("change", maj);
}
