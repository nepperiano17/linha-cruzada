(() => {
  "use strict";

  const CONFIG_URL = window.LC_SUPABASE_URL;
  const CONFIG_KEY = window.LC_SUPABASE_ANON_KEY;
  const isConfigured = CONFIG_URL && CONFIG_KEY &&
    !CONFIG_URL.includes("COLE_AQUI") && !CONFIG_KEY.includes("COLE_AQUI");

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function safeText(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value == null ? "" : String(value);
    return el;
  }

  function renderForum(payload) {
    const mount = document.getElementById("lc-live-event");
    if (!mount || !payload || mount.dataset.rendered === "yes") return;

    const article = document.createElement("article");
    article.className = "discussion lc-live-discussion";
    article.dataset.search = [
      payload.user_name, payload.post_title, payload.post_body
    ].join(" ").toLowerCase();

    const title = safeText("h3", "", payload.post_title || "Nova publicação");
    const meta = safeText("div", "meta",
      `${payload.user_name || "novo_usuario"} · publicação recente · usuário ativo`);
    const body = safeText("p", "", payload.post_body || "");

    const footer = document.createElement("div");
    footer.className = "discussion-footer";
    footer.appendChild(safeText("span", "tag", "Novo relato"));
    footer.appendChild(safeText("span", "lc-online-label", "● online"));

    article.append(title, meta, body, footer);
    mount.appendChild(article);
    mount.dataset.rendered = "yes";

    // Include the newly arrived account in the sidebar user list, when present.
    const userList = document.querySelector(".user-list");
    if (userList && payload.user_name) {
      const row = document.createElement("div");
      row.className = "user";
      row.appendChild(safeText("span", "", payload.user_name));
      row.appendChild(safeText("span", "online", "● ativo"));
      userList.prepend(row);
    }

    // Refresh existing forum filtering logic so the new post respects the search box.
    const search = document.getElementById("search");
    if (search) search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function renderArchive(payload) {
    const mount = document.getElementById("lc-event-documents");
    if (!mount || !payload || mount.dataset.rendered === "yes") return;
    if (!Array.isArray(payload.documents)) return;

    payload.documents.slice(0, 2).forEach((doc, index) => {
      const article = document.createElement("article");
      article.className = "document lc-live-document";
      article.dataset.search = `${doc.title || ""} ${doc.body || ""}`.toLowerCase();

      const header = document.createElement("div");
      header.className = "document-header";

      header.appendChild(safeText("div", "file-icon", "TXT"));

      const main = document.createElement("div");
      main.className = "document-main";
      main.appendChild(safeText("div", "document-code", `DOC-005/006 · ARQUIVO ADICIONAL ${index + 1}`));
      main.appendChild(safeText("div", "document-title", doc.title || `Documento adicional ${index + 1}`));
      main.appendChild(safeText("div", "document-description", "Material disponibilizado por um membro da comunidade."));
      header.appendChild(main);

      const meta = document.createElement("div");
      meta.className = "document-meta";
      meta.appendChild(safeText("span", "document-date", "Acesso liberado"));
      meta.appendChild(safeText("span", "status available", "Disponível"));
      header.appendChild(meta);

      const details = document.createElement("details");
      details.className = "document-details";
      details.appendChild(safeText("summary", "", "Visualizar documento"));

      const content = document.createElement("div");
      content.className = "document-content";
      const paper = document.createElement("div");
      paper.className = "paper";
      paper.appendChild(safeText("div", "paper-company", "LINHA CRUZADA — ARQUIVO COMUNITÁRIO"));
      const paragraph = safeText("p", "", doc.body || "");
      paragraph.style.whiteSpace = "pre-wrap";
      paper.appendChild(paragraph);
      content.appendChild(paper);
      details.appendChild(content);

      article.append(header, details);
      mount.appendChild(article);
    });

    mount.dataset.rendered = "yes";

    // Update the catalog count from four existing documents to six.
    const firstValue = document.querySelector(".archive-info .info-card .info-value");
    if (firstValue) firstValue.textContent = "06";

    const search = document.getElementById("search");
    if (search) search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  async function start() {
    if (!isConfigured) {
      // The public pages remain usable before Supabase is configured.
      return;
    }

    try {
      if (!window.supabase) {
        await addScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      }
      const client = window.supabase.createClient(CONFIG_URL, CONFIG_KEY);

      const apply = (row) => {
        if (!row || row.published !== true || !row.payload) return;
        renderForum(row.payload);
        renderArchive(row.payload);
      };

      // Initial fetch is important: players arriving after publication still see it.
      const { data, error } = await client
        .from("linha_cruzada_event")
        .select("published,payload")
        .eq("id", 1)
        .maybeSingle();

      if (!error) apply(data);

      // Realtime makes the event appear without refreshing for players already online.
      client
        .channel("linha-cruzada-global-event")
        .on("postgres_changes", {
          event: "UPDATE",
          schema: "public",
          table: "linha_cruzada_event",
          filter: "id=eq.1"
        }, (change) => apply(change.new))
        .subscribe();
    } catch (error) {
      console.error("Linha Cruzada: não foi possível carregar o evento.", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
