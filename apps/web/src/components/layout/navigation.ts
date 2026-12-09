import { useCallback, useEffect, useState } from "react";

export type AppRoutePath = "/" | "/consulta" | "/login" | "/gestion" | "/campo";

const NAV_EVENT = "pulsobq:navigate";

export function normalizePathname(rawPath: string): AppRoutePath {
  const clean = rawPath.split("?")[0]?.replace(/\/+$/, "") || "/";
  if (clean === "" || clean === "/") return "/";
  if (clean === "/consulta") return "/consulta";
  if (clean === "/login") return "/login";
  if (clean === "/gestion") return "/gestion";
  if (clean === "/campo") return "/campo";
  return "/";
}

export function navigateTo(to: string, options?: { replace?: boolean }): void {
  if (typeof window === "undefined") return;
  const current = window.location.pathname + window.location.search;
  if (current === to) return;

  if (options?.replace) {
    window.history.replaceState(null, "", to);
  } else {
    window.history.pushState(null, "", to);
  }
  window.dispatchEvent(new CustomEvent(NAV_EVENT));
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

  return {
    pathname,
    search,
    isPublicPortal: pathname === "/" || pathname === "/consulta",
    navigate,
  };
}
