function buildScenes() {
  const totalScenes = Math.max(1, Math.ceil(S.dur / S.sceneDur));
  const panelsPerScene = S.subMode === "auto" ? (S.sceneDur >= 10 ? 4 : 2) : Number(S.subMode);
  const totalPanels = totalScenes * panelsPerScene;

  const title = ($("sbTitle").value || "").trim() || "Cerita Visual";
  const subject = ($("subject").value || "").trim() || "subjek utama";
  const rawScript = ($("script").value || "").trim();

  const charRefName = (S.refs.char1Name || "").trim();
  const propRefName = (S.refs.propName || "").trim();
  const bgRefName = (S.refs.bgName || "").trim();

  const charIdentity = S.refs.char1
    ? `${charRefName || "karakter sesuai foto upload"} [referensi karakter terunggah]`
    : (charRefName || "pemeran utama");

  const propIdentity = S.refs.prop
    ? `${propRefName || subject} [referensi produk/objek terunggah]`
    : (propRefName || subject);

  const bgIdentity = S.refs.bg
    ? `${bgRefName || "latar sesuai foto upload"} [referensi latar terunggah]`
    : (bgRefName || "latar sesuai konteks cerita");

  const scriptLines = rawScript
    ? rawScript.split(/[\n.!?]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  const shots = ["Wide / Establishing Shot", "Medium Shot", "Close-Up Detail", "Medium / Closing Shot"];

  const arcRoles = [
    "Pembukaan — memperkenalkan topik & konteks awal",
    "Tahap awal — interaksi pertama dengan subjek/produk",
    "Proses inti — aksi utama & detail penggunaan",
    "Hasil & penutup — kondisi akhir yang jelas"
  ];

  S.scenes = Array.from({ length: totalScenes }, (_, scIdx) => {
    const isFirstScene = scIdx === 0;
    const isLastScene = scIdx === totalScenes - 1;
    const scenePhase = totalScenes === 1
      ? "Alur penuh dari awal sampai akhir"
      : isFirstScene
        ? "Awal cerita (pembukaan & pengenalan)"
        : isLastScene
          ? "Akhir cerita (hasil akhir & kesimpulan)"
          : `Lanjutan cerita (tahap ${scIdx + 1} dari ${totalScenes})`;

    const panels = Array.from({ length: panelsPerScene }, (__, pIdx) => {
      const globalIdx = scIdx * panelsPerScene + pIdx;
      const roleLabel = arcRoles[pIdx % arcRoles.length];
      const shot = shots[pIdx % shots.length];

      let scriptBeat = "";
      if (scriptLines.length > 0) {
        scriptBeat = scriptLines[globalIdx % scriptLines.length];
      } else {
        scriptBeat = `${title} — ${roleLabel}`;
      }

      const panelDesc = [
        `[${scenePhase}] ${scriptBeat}`,
        `Subjek: ${subject} & ${propIdentity}`,
        `Karakter: ${charIdentity}`,
        `Latar: ${bgIdentity}`
      ].join(" | ");

      const voLine = scriptLines[globalIdx]
        ? scriptLines[globalIdx]
        : `${scriptBeat} untuk ${subject}.`;

      return {
        shot,
        role: roleLabel,
        scriptBeat,
        desc: panelDesc,
        vo: voLine
      };
    });

    const durThisScene = Math.min(S.sceneDur, Math.max(4, S.dur - scIdx * S.sceneDur));

    return {
      durSec: durThisScene,
      phase: scenePhase,
      panels,
      vo: panels.map((p) => p.vo).join(" "),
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

  const title = ($("sbTitle").value || "").trim() || "Storyboard";
  const subject = ($("subject").value || "").trim() || "main subject";
  const rawScript = ($("script").value || "").trim();

  const refAnchorLines = [];
  if (S.refs.char1) {
    refAnchorLines.push(
      `- CHARACTER UPLOAD ANCHOR (${(S.refs.char1Name || "").trim() || "uploaded character"}): Maintain identical character appearance, face/hair/hijab, and clothing across all ${sc.panels.length} panels.`
    );
  }
  if (S.refs.prop) {
    refAnchorLines.push(
      `- PRODUCT UPLOAD ANCHOR (${(S.refs.propName || "").trim() || subject}): Maintain identical product shape, packaging, color, and label design across all ${sc.panels.length} panels.`
    );
  }
  if (S.refs.bg) {
    refAnchorLines.push(
      `- BACKGROUND UPLOAD ANCHOR (${(S.refs.bgName || "").trim() || "uploaded background"}): Keep environment, lighting mood, and setting consistent with the uploaded background across all ${sc.panels.length} panels.`
    );
  }

  const previousScenesSummary = scIdx > 0
    ? S.scenes
        .slice(0, scIdx)
        .map((prevSc, idx) => `Scene ${idx + 1} (${prevSc.phase}): ${prevSc.panels.map((p) => p.scriptBeat).join(" -> ")}`)
        .join(" || ")
    : "";

  const panelPrompts = sc.panels
    .map((p, i) => `Panel ${i + 1} [${p.shot} | ${p.role}]: ${p.scriptBeat}. Subject "${subject}" with ${S.refs.char1 ? (S.refs.char1Name || "uploaded character") : "main character"} and ${S.refs.prop ? (S.refs.propName || subject) : subject} in ${S.refs.bg ? (S.refs.bgName || "story setting") : "matching scene setting"}.`)
    .join("\n");

  return [
    `Generate a clean ${cols}x${rows} storyboard grid (${sc.panels.length} equal panels) in ${S.fmt} aspect ratio with thin clean borders, ordered left-to-right, top-to-bottom.`,
    `Title: "${title}".`,
    `Core Subject: "${subject}".`,
    rawScript ? `Full Story Script: "${rawScript}".` : "",
    `Story Progression: This is Scene ${scIdx + 1} of ${S.scenes.length} (${sc.phase}).`,
    refAnchorLines.length ? `Uploaded Visual Reference Locks:\n${refAnchorLines.join("\n")}` : "",
    previousScenesSummary
      ? `STRICT ANTI-REPEAT FROM EARLIER SCENES: Already covered in earlier scenes -> ${previousScenesSummary}. Advance the story forward into new non-repeated actions.`
      : "Start the story cleanly in Scene 1 and progress step by step across all panels.",
    `Panel-by-Panel Sequence:\n${panelPrompts}`,
    `Visual Style: ${st.p}.`,
    `STRICT RULES: NO text, NO letters, NO words, NO numbers, NO captions, NO UI buttons, NO watermarks, and NO random unrelated props inside any panel.`,
    `Negative prompt: ${st.x}, text, letters, words, captions, watermarks, duplicate frame`
  ].filter(Boolean).join("\n");
}
