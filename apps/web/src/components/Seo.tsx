import { useEffect } from "react";
import { loadConfig } from "../config";

export interface SeoProps {
  title: string;
  description: string;
  path?: string;
}

export function Seo({ title, description, path = "/" }: SeoProps) {
  useEffect(() => {
    document.title = title;
    const ensure = (selector: string, create: () => HTMLElement) => {
      let el = document.head.querySelector(selector) as HTMLElement | null;
      if (!el) {
        el = create();
        document.head.appendChild(el);
      }
      return el;
    };

    const desc = ensure('meta[name="description"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("name", "description");
      return m;
    });
    desc.setAttribute("content", description);

    const ogTitle = ensure('meta[property="og:title"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("property", "og:title");
      return m;
    });
    ogTitle.setAttribute("content", title);

    const ogDesc = ensure('meta[property="og:description"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("property", "og:description");
      return m;
    });
    ogDesc.setAttribute("content", description);

    const ogType = ensure('meta[property="og:type"]', () => {
      const m = document.createElement("meta");
      m.setAttribute("property", "og:type");
      return m;
    });
    ogType.setAttribute("content", "website");

    void loadConfig().then((cfg) => {
      const url = `${cfg.appUrl.replace(/\/$/, "")}${path}`;
      const ogUrl = ensure('meta[property="og:url"]', () => {
        const m = document.createElement("meta");
        m.setAttribute("property", "og:url");
        return m;
      });
      ogUrl.setAttribute("content", url);
      const canonical = ensure('link[rel="canonical"]', () => {
        const l = document.createElement("link");
        l.setAttribute("rel", "canonical");
        return l;
      }) as HTMLLinkElement;
      canonical.href = url;
    });
  }, [title, description, path]);

  return null;
}
