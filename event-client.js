(() => {
  "use strict";
  const CONFIG_URL = window.LC_SUPABASE_URL;
  const CONFIG_KEY = window.LC_SUPABASE_ANON_KEY;
  const isConfigured = CONFIG_URL && CONFIG_KEY &&
    !CONFIG_URL.includes("COLE_AQUI") && !CONFIG_KEY.includes("COLE_AQUI");

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function safeText(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value == null ? "" : String(value);
    return el;
  }

  function renderForum(payload, isTest) {
    const mount = document.getElementById("lc-live-event");
    if (!mount || !payload) return;
    const key = isTest ? "testRendered" : "officialRendered";
    if (mount.dataset[key] === "yes") return;

    const article = document.createElement("article");
    article.className = "discussion lc-live-discussion" + (isTest ? " lc-test-discussion" : "");
    article.dataset.search = [payload.user_name, payload.post_title, payload.post_body].join(" ").toLowerCase();

    const title = safeText("h3", "", payload.post_title || "Nova publicação");
    const meta = safeText("div", "meta",
      `${payload.user_name || "novo_usuario"} · publicação recente · usuário ativo${isTest ? " · EVENTO DE TESTE" : ""}`);
    const body = safeText("p", "", payload.post_body || "");
    const footer = document.createElement("div");
    footer.className = "discussion-footer";
    footer.appendChild(safeText("span", "tag", isTest ? "TESTE — CONTEÚDO FICTÍCIO" : "Novo relato"));
    footer.appendChild(safeText("span", "lc-online-label", "● online"));
    article.append(title, meta, body, footer);
    mount.appendChild(article);
    mount.dataset[key] = "yes";

    const userList = document.querySelector(".user-list");
    if (userList && payload.user_name) {
      const row = document.createElement("div");
      row.className = "user";
      row.appendChild(safeText("span", "", payload.user_name));
      row.appendChild(safeText("span", "online", isTest ? "● teste" : "● ativo"));
      userList.prepend(row);
    }
    const search = document.getElementById("search");
    if (search) search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function renderArchive(payload, isTest) {
    const mount = document.getElementById("lc-event-documents");
    if (!mount || !payload || !Array.isArray(payload.documents)) return;
    const key = isTest ? "testDocsRendered" : "officialDocsRendered";
    if (mount.dataset[key] === "yes") return;

    payload.documents.slice(0, 2).forEach((doc, index) => {
      const article = document.createElement("article");
      article.className = "document lc-live-document" + (isTest ? " lc-test-document" : "");
      article.dataset.search = `${doc.title || ""} ${doc.body || ""}`.toLowerCase();
      const header = document.createElement("div");
      header.className = "document-header";
      header.appendChild(safeText("div", "file-icon", doc.image_url ? "PNG" : "TXT"));
      const main = document.createElement("div");
      main.className = "document-main";
      main.appendChild(safeText("div", "document-code",
        isTest ? `TESTE-${String(index + 1).padStart(2,"0")} · DOCUMENTO FICTÍCIO` : `DOC-005/006 · ARQUIVO ADICIONAL ${index + 1}`));
      main.appendChild(safeText("div", "document-title", doc.title || `Documento adicional ${index + 1}`));
      main.appendChild(safeText("div", "document-description",
        isTest ? "Material fictício para teste de funcionamento." : "Material disponibilizado por um membro da comunidade."));
      header.appendChild(main);
      const meta = document.createElement("div");
      meta.className = "document-meta";
      meta.appendChild(safeText("span", "document-date", isTest ? "AMBIENTE DE TESTE" : "Acesso liberado"));
      meta.appendChild(safeText("span", "status available", isTest ? "TESTE" : "Disponível"));
      header.appendChild(meta);

      const details = document.createElement("details");
      details.className = "document-details";
      details.appendChild(safeText("summary", "", "Visualizar documento"));
      const content = document.createElement("div");
      content.className = "document-content";
      const paper = document.createElement("div");
      paper.className = "paper";
      paper.appendChild(safeText("div", "paper-company",
        isTest ? "LINHA CRUZADA — DOCUMENTO DE TESTE" : "LINHA CRUZADA — ARQUIVO COMUNITÁRIO"));
      if (doc.image_url) {
        const link = document.createElement("a");
        link.href = doc.image_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", "Abrir imagem do documento em tamanho original");
        const image = document.createElement("img");
        image.src = doc.image_url;
        image.alt = doc.title || "Documento digitalizado";
        image.loading = "lazy";
        image.style.cssText = "display:block;width:100%;height:auto;max-height:none;object-fit:contain;margin:12px auto;border:1px solid #d8d2c7";
        link.appendChild(image);
        paper.appendChild(link);
      } else {
        const paragraph = safeText("p", "", doc.body || "");
        paragraph.style.whiteSpace = "pre-wrap";
        paper.appendChild(paragraph);
      }
      content.appendChild(paper);
      details.appendChild(content);
      article.append(header, details);
      mount.appendChild(article);
    });
    mount.dataset[key] = "yes";

    if (!isTest) {
      const firstValue = document.querySelector(".archive-info .info-card .info-value");
      if (firstValue) firstValue.textContent = "06";
    }
    const search = document.getElementById("search");
    if (search) search.dispatchEvent(new Event("input", { bubbles: true }));
  }

  async function start() {
    if (!isConfigured) return;
    try {
      if (!window.supabase) await addScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");
      const client = window.supabase.createClient(CONFIG_URL, CONFIG_KEY);

      async function loadTable(table, channel, isTest) {
        const { data, error } = await client.from(table)
          .select("published,payload").eq("id", 1).maybeSingle();
        const apply = row => {
          if (!row || row.published !== true || !row.payload) return;
          renderForum(row.payload, isTest);
          renderArchive(row.payload, isTest);
        };
        if (!error) apply(data);
        client.channel(channel).on("postgres_changes", {
          event: "UPDATE", schema: "public", table, filter: "id=eq.1"
        }, change => apply(change.new)).subscribe();
      }

      // Each stream is isolated: the test never consumes or replaces the official event.
      await Promise.all([
        loadTable("linha_cruzada_event", "linha-cruzada-official-event", false),
        loadTable("linha_cruzada_test_event", "linha-cruzada-test-event", true)
      ]);
    } catch (error) {
      console.error("Linha Cruzada: não foi possível carregar os eventos.", error);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
