import { useCallback, useEffect, useState } from "react";

export type AppRoutePath =
  | "/"
  | "/consulta"
  | "/zonas"
  | "/guia"
  | "/ficha"
  | "/familia"
  | "/prediccion"
  | "/login"
  | "/gestion"
  | "/campo"
  | "/vigia"
  | "/vigia/unete"
  | "/vigia/alta";

const NAV_EVENT = "pulsobq:navigate";

export function normalizePathname(rawPath: string): AppRoutePath {
  const clean = rawPath.split("?")[0]?.replace(/\/+$/, "") || "/";
  if (clean === "" || clean === "/") return "/";
  if (clean === "/consulta" || clean === "/mapa") return "/consulta";
  if (clean === "/zonas") return "/zonas";
  if (clean === "/guia") return "/guia";
  if (clean === "/ficha") return "/ficha";
  if (clean === "/familia") return "/familia";
  if (clean === "/prediccion") return "/prediccion";
  if (clean === "/login") return "/login";
  if (clean === "/gestion") return "/gestion";
  if (clean === "/campo") return "/campo";
  if (clean === "/vigia" || clean === "/vigia/unete" || clean === "/vigia/alta") return clean;
  return "/";
}

export function navigateTo(to: string, options?: { replace?: boolean }): void {
  if (typeof window === "undefined") return;
  const current = window.location.pathname + window.location.search;
  if (current === to) return;

  const commit = () => {
    if (options?.replace) {
      window.history.replaceState(null, "", to);
    } else {
      window.history.pushState(null, "", to);
    }
    window.dispatchEvent(new CustomEvent(NAV_EVENT));
  };

  const docWithTransition = document as Document & {
    startViewTransition?: (cb: () => void) => void;
  };
  if (
    typeof docWithTransition.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    docWithTransition.startViewTransition(commit);
  } else {
    commit();
  }
}

export function useNavigation() {
  const [pathname, setPathname] = useState<AppRoutePath>(() =>
    typeof window !== "undefined"
      ? normalizePathname(window.location.pathname)
      : "/",
  );
  const [search, setSearch] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.search : "",
  );

  useEffect(() => {
    const sync = () => {
      setPathname(normalizePathname(window.location.pathname));
      setSearch(window.location.search);
    };
    window.addEventListener("popstate", sync);
    window.addEventListener(NAV_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(NAV_EVENT, sync);
    };
  }, []);

  const navigate = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      navigateTo(to, options);
    },
    [],
  );

  const isPublicPortal =
    pathname === "/" ||
    pathname === "/consulta" ||
    pathname === "/zonas" ||
    pathname === "/guia" ||
    pathname === "/ficha";

  return {
    pathname,
    search,
    isPublicPortal,
    navigate,
  };
}
