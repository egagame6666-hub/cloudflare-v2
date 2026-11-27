function buildScenes() {
  const totalScenes = Math.max(1, Math.ceil(S.dur / S.sceneDur));
  const panelsPerScene = S.subMode === "auto" ? (S.sceneDur >= 10 ? 4 : 2) : Number(S.subMode);
  const totalPanelsNeeded = totalScenes * panelsPerScene;

  const rawScript = $("script").value.trim();
  const subj = $("subject").value.trim() || "subjek utama";
  const charLabel = S.refs.char1 ? (S.refs.char1Name || "karakter sesuai foto referensi") : "karakter utama";
  const propLabel = S.refs.prop ? (S.refs.propName || subj) : subj;
  const bgLabel = S.refs.bg ? (S.refs.bgName || "latar sesuai foto referensi") : "suasana natural";

  let parts = rawScript
    ? rawScript.split(/[\n.!?]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const stages = [
    `Pembukaan memperlihatkan ${charLabel} bersama ${propLabel} di ${bgLabel}`,
    `Tahap awal membuka/mempersiapkan ${propLabel} dengan jelas`,
    `Proses pemakaian atau interaksi langsung dengan ${propLabel}`,
    `Detail tekstur dan hasil pemakaian pada ${propLabel}`,
    `Ekspresi dan suasana lanjutan setelah mencoba ${propLabel}`,
    `Penutup hasil akhir yang rapi dan meyakinkan bersama ${propLabel}`
  ];

  const beats = [];
  const shots = ["Medium Shot", "Close-Up", "Detail Macro", "Medium Shot", "Close-Up", "Wide Shot"];

  for (let i = 0; i < totalPanelsNeeded; i++) {
    const shot = shots[i % shots.length];
    let desc = "";
    let vo = "";

    if (parts.length > 0) {
      const baseLine = parts[i % parts.length];
      const stageNote = parts.length < totalPanelsNeeded
        ? ` — ${stages[i % stages.length]}`
        : "";
      desc = `${baseLine}${stageNote}`;
      vo = i < parts.length ? baseLine : `${baseLine} (${stages[i % stages.length]})`;
    } else {
      desc = `${stages[i % stages.length]} (${propLabel})`;
      vo = stages[i % stages.length];
    }

    beats.push({ shot, desc, vo });
  }

  S.scenes = Array.from({ length: totalScenes }, (_, scIdx) => {
    const start = scIdx * panelsPerScene;
    const slice = beats.slice(start, start + panelsPerScene);
    const durThisScene = Math.min(S.sceneDur, Math.max(4, S.dur - scIdx * S.sceneDur));
    return {
      durSec: durThisScene,
      panels: slice,
      vo: slice.map((b) => b.vo).join(" "),
      resultImg: null,
      genState: "idle",
      genError: ""
    };
  });
}

function buildScenePrompt(sc, scIdx) {
  const fmtObj = FMTS[S.fmt];
  const [cols, rows] = fmtObj.grid[sc.panels.length] || [2, 2];
  const st = STYLES[S.style];
  const subj = $("subject").value.trim() || "main subject";

  const refSpecs = [];
  if (S.refs.char1) refSpecs.push(`uploaded character reference (${S.refs.char1Name || "main character"})`);
  if (S.refs.prop)  refSpecs.push(`uploaded product reference (${S.refs.propName || subj})`);
  if (S.refs.bg)    refSpecs.push(`uploaded background/location reference (${S.refs.bgName || "setting"})`);

  const prevSummary = scIdx > 0
    ? S.scenes[scIdx - 1].panels.map((p) => p.desc).join("; ")
    : "";

  const panelLines = sc.panels.map((p, idx) =>
    `Panel ${idx + 1} (${p.shot}): ${p.desc}`
  ).join("\n");

  return [
    `Clean ${cols}x${rows} storyboard grid (${sc.panels.length} distinct equal panels) in ${S.fmt} aspect ratio with thin dark borders, reading left-to-right, top-to-bottom.`,
    `Core subject: ${subj}.`,
    refSpecs.length ? `Uploaded visual references to match consistently: ${refSpecs.join(", ")}.` : "",
    `Visual style: ${st.p}.`,
    prevSummary ? `DO NOT REPEAT previous scene actions (${prevSummary}). Show strictly progressive new moments:` : "Show progressive sequential actions across panels:",
    panelLines,
    `STRICT RULE: Zero text, zero letters, zero words, zero captions, zero UI overlays, zero watermarks anywhere in the image.`,
    `Negative prompt: ${st.x}, text, letters, words, gibberish, watermark, logo text`
  ].filter(Boolean).join("\n");
}
