function buildScenes() {
  const totalScenes = Math.max(1, Math.ceil(S.dur / S.sceneDur));
  const panelsPerScene = S.subMode === "auto" ? (S.sceneDur >= 10 ? 4 : 2) : Number(S.subMode);
  const totalPanels = totalScenes * panelsPerScene;

  const title = (($("sbTitle") && $("sbTitle").value) || "").trim();
  const subject = (($("subject") && $("subject").value) || "").trim();
  const rawScript = (($("script") && $("script").value) || "").trim();

  const charName = ((S.refs && S.refs.char1Name) || "").trim();
  const propName = ((S.refs && S.refs.propName) || "").trim();
  const bgName = ((S.refs && S.refs.bgName) || "").trim();

  const charRef = (S.refs && S.refs.char1)
    ? `${charName || "karakter sesuai foto upload"} (mengikuti referensi gambar karakter)`
    : charName;
  const propRef = (S.refs && S.refs.prop)
    ? `${propName || subject || "produk sesuai foto upload"} (mengikuti referensi gambar produk)`
    : propName;
  const bgRef = (S.refs && S.refs.bg)
    ? `${bgName || "latar sesuai foto upload"} (mengikuti referensi gambar latar)`
    : bgName;

  const lines = rawScript
    ? rawScript.split(/\n+|[.!?]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const anchorParts = [
    title ? `Judul: ${title}` : "",
    subject ? `Subjek: ${subject}` : "",
    charRef ? `Karakter: ${charRef}` : "",
    propRef ? `Produk: ${propRef}` : "",
    bgRef ? `Latar: ${bgRef}` : ""
  ].filter(Boolean);

  const fallbackTopic = [title, subject].filter(Boolean).join(" - ") || "konsep storyboard";
  const shots = ["Wide Shot", "Medium Shot", "Close-Up", "Medium Shot", "Detail Shot", "Closing Shot"];

  S.scenes = Array.from({ length: totalScenes }, (_, scIdx) => {
    const isFirst = scIdx === 0;
    const isLast = scIdx === totalScenes - 1;
    const phase = totalScenes === 1
      ? "Alur penuh"
      : isFirst
        ? "Awal cerita"
        : isLast
          ? "Akhir cerita"
          : `Bagian ${scIdx + 1}/${totalScenes}`;

    const panels = Array.from({ length: panelsPerScene }, (__, pIdx) => {
      const globalIdx = scIdx * panelsPerScene + pIdx;
      const hasLine = lines.length > 0;
      const lineText = hasLine
        ? lines[globalIdx % lines.length]
        : `${fallbackTopic} — bagian ${globalIdx + 1} dari ${totalPanels}`;

      const extraNote = (hasLine && globalIdx >= lines.length)
        ? ` (lanjutan detail ke-${Math.floor(globalIdx / lines.length) + 1})`
        : "";

      const desc = [
        `[${phase}] ${lineText}${extraNote}`,
        ...anchorParts
      ].join(" | ");

      const vo = hasLine
        ? (globalIdx < lines.length ? lineText : `${lineText}${extraNote}`)
        : `${fallbackTopic}, bagian ${globalIdx + 1}.`;

      return {
        shot: shots[globalIdx % shots.length],
        rawLine: lineText,
        desc,
        vo
      };
    });

    const durThisScene = Math.min(S.sceneDur, Math.max(4, S.dur - scIdx * S.sceneDur));
    return {
      durSec: durThisScene,
      phase,
      panels,
      vo: panels.map((p) => p.vo).join(" "),
      resultImg: null,
      genState: "idle",
      genError: "",
      showPrompt: false
    };
  });
}

function buildScenePrompt(sc, scIdx) {
  const fmtObj = FMTS[S.fmt];
  const [cols, rows] = fmtObj.grid[sc.panels.length] || [2, 2];
  const st = STYLES[S.style];

  const title = (($("sbTitle") && $("sbTitle").value) || "").trim();
  const subject = (($("subject") && $("subject").value) || "").trim();
  const rawScript = (($("script") && $("script").value) || "").trim();

  const refSpecs = [];
  if (S.refs && S.refs.char1) {
    refSpecs.push(`Character image uploaded (${(S.refs.char1Name || "").trim() || "subject person"}): keep consistent appearance across all panels.`);
  }
  if (S.refs && S.refs.prop) {
    refSpecs.push(`Product/object image uploaded (${(S.refs.propName || "").trim() || subject || "main product"}): keep consistent packaging/shape across all panels.`);
  }
  if (S.refs && S.refs.bg) {
    refSpecs.push(`Background image uploaded (${(S.refs.bgName || "").trim() || "scene setting"}): keep consistent environment across all panels.`);
  }

  const prevScenes = scIdx > 0
    ? S.scenes.slice(0, scIdx).map((prev, i) => `Scene ${i + 1}: ${prev.panels.map((p) => p.rawLine).join(" -> ")}`).join(" || ")
    : "";

  const panelLines = sc.panels.map((p, idx) =>
    `Panel ${idx + 1} (${p.shot}): ${p.desc}`
  ).join("\n");

  return [
    `Create a clean ${cols}x${rows} storyboard grid (${sc.panels.length} distinct equal panels) in ${S.fmt} aspect ratio with thin borders, reading left-to-right, top-to-bottom.`,
    title ? `Storyboard Title: ${title}` : "",
    subject ? `Main Subject / Product: ${subject}` : "",
    rawScript ? `User Storyboard Script: ${rawScript}` : "",
    `Scene ${scIdx + 1} of ${S.scenes.length} (${sc.phase}).`,
    refSpecs.length ? `Uploaded Reference Guides:\n${refSpecs.join("\n")}` : "",
    prevScenes ? `Do NOT repeat earlier scenes (${prevScenes}). Move forward to new moments:` : "Follow this exact storyboard progression:",
    panelLines,
    `Style: ${st.p}.`,
    `STRICT RULE: NO text, NO words, NO letters, NO numbers, NO captions, NO UI buttons, NO watermarks inside any panel.`,
    `Negative prompt: ${st.x}, text, letters, words, captions, watermarks`
  ].filter(Boolean).join("\n");
}
