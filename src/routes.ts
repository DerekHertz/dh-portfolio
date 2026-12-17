export const publicPages = {
  home: "Home",
  projects: "Projects",
  about: "About",
  resume: "Resume",
  contact: "Contact",
};
export const pages = { ...publicPages, system: "Design system" };
export type Page = keyof typeof pages;

export function currentRoute(): Page {
  const hash = window.location.hash.slice(1);
  if (hash === "desktop") return "about";
  if (hash === "arcade") return "projects";
  return Object.hasOwn(pages, hash) ? (hash as Page) : "home";
}
