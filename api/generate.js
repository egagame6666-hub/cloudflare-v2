function buildScenes() {
  const totalScenes = Math.max(1, Math.ceil(S.dur / S.sceneDur));
  const panelsPerScene = S.subMode === "auto" ? (S.sceneDur >= 10 ? 4 : 2) : Number(S.subMode);
  const totalPanels = totalScenes * panelsPerScene;

  const title = (($("sbTitle") && $("sbTitle").value) || "").trim() || "Cerita Konten";
  const subject = (($("subject") && $("subject").value) || "").trim() || "subjek utama";
  const rawScript = (($("script") && $("script").value) || "").trim();

  const charName = ((S.refs && S.refs.char1Name) || "").trim();
  const propName = ((S.refs && S.refs.propName) || "").trim();
  const bgName = ((S.refs && S.refs.bgName) || "").trim();

  const charRef = (S.refs && S.refs.char1)
    ? `${charName || "karakter sesuai foto referensi"} (mengikuti foto referensi karakter)`
    : (charName || "pemeran utama sesuai cerita");

  const propRef = (S.refs && S.refs.prop)
    ? `${propName || subject} (mengikuti foto referensi produk/subjek)`
    : (propName || subject);

  const bgRef = (S.refs && S.refs.bg)
    ? `${bgName || "latar sesuai foto referensi"} (mengikuti foto referensi latar)`
    : (bgName || "latar yang sesuai dengan judul & skrip");

  // Pecah skrip per kalimat atau baris baru
  const scriptSegments = rawScript
    ? rawScript.split(/\n+|[.!?]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  // Rangkaian tahapan adaptif yang selalu mengacu pada Judul, Subjek & Skrip (bukan kasir)
  const adaptiveSteps = [
    {
      role: "Pembukaan",
      shot: "Wide / Establishing Shot",
      action: `Membuka cerita "${title}" dengan menampilkan ${subject} (${propRef}) bersama ${charRef} di ${bgRef}`,
      vo: `Kita mulai bahas ${title}, fokus pada ${subject}.`
    },
    {
      role: "Tahap Awal",
      shot: "Medium Shot",
      action: `Memperlihatkan langkah awal interaksi dengan ${propRef} dalam konteks "${title}"`,
      vo: `Di tahap awal, ${subject} mulai digunakan sesuai kebutuhan.`
    },
    {
      role: "Proses Inti",
      shot: "Close-Up Detail",
      action: `Menyorot detail penggunaan ${propRef} secara jelas dan berkesinambungan untuk "${title}"`,
      vo: `Perhatikan detail penggunaan ${subject} agar hasilnya maksimal.`
    },
    {
      role: "Hasil & Penutup",
      shot: "Medium / Closing Shot",
      action: `Menampilkan hasil akhir dari ${propRef} dan ekspresi/suasana penutup untuk "${title}"`,
      vo: `Ini dia hasil akhirnya untuk ${title} menggunakan ${subject}.`
    }
  ];

  S.scenes = Array.from({ length: totalScenes }, (_, scIdx) => {
    const isFirst = scIdx === 0;
    const isLast = scIdx === totalScenes - 1;
    const phase = totalScenes === 1
      ? "Alur lengkap (awal hingga akhir)"
      : isFirst
        ? "Awal cerita (pembukaan)"
        : isLast
          ? "Akhir cerita (hasil & penutup)"
          : `Lanjutan cerita (bagian ${scIdx + 1}/${totalScenes})`;

    const panels = Array.from({ length: panelsPerScene }, (__, pIdx) => {
      const globalIdx = scIdx * panelsPerScene + pIdx;
      const step = adaptiveSteps[pIdx % adaptiveSteps.length];

      // Jika user menulis skrip, gunakan bagian skrip secara berurutan; jika skrip lebih pendek dari jumlah panel,
      // kaitkan lanjutan tahapan dengan potongan skrip user + Judul & Subjek
      const hasUserLine = scriptSegments.length > 0;
      const userLine = hasUserLine
        ? scriptSegments[globalIdx % scriptSegments.length]
        : "";

      const coreAction = hasUserLine
        ? (globalIdx < scriptSegments.length
            ? `${userLine} — fokus pada ${propRef}, pemeran ${charRef}, di ${bgRef}`
            : `${step.role} untuk "${userLine}" (${title}) — subjek: ${propRef}, pemeran: ${charRef}, latar: ${bgRef}`)
        : `${step.action} (${title})`;

      const voText = hasUserLine
        ? (globalIdx < scriptSegments.length
            ? userLine
            : `${userLine} (${step.role} - ${subject})`)
        : step.vo;

      return {
        shot: step.shot,
        role: step.role,
        scriptBeat: hasUserLine ? userLine : title,
        desc: `[${phase}] ${coreAction}`,
        vo: voText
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
      genError: ""
    };
  });
}

function buildScenePrompt(sc, scIdx) {
  const fmtObj = FMTS[S.fmt];
  const [cols, rows] = fmtObj.grid[sc.panels.length] || [2, 2];
  const st = STYLES[S.style];

  const title = (($("sbTitle") && $("sbTitle").value) || "").trim() || "Storyboard";
  const subject = (($("subject") && $("subject").value) || "").trim() || "main subject";
  const rawScript = (($("script") && $("script").value) || "").trim();

  const refLocks = [];
  if (S.refs && S.refs.char1) {
    refLocks.push(`- Character Reference (${(S.refs.char1Name || "").trim() || "uploaded character"}): Keep the exact same character identity across all panels.`);
  }
  if (S.refs && S.refs.prop) {
    refLocks.push(`- Product/Subject Reference (${(S.refs.propName || "").trim() || subject}): Keep the exact same product/subject appearance across all panels.`);
  }
  if (S.refs && S.refs.bg) {
    refLocks.push(`- Background Reference (${(S.refs.bgName || "").trim() || "uploaded background"}): Keep the exact same setting/background across all panels.`);
  }

  const prevScenes = scIdx > 0
    ? S.scenes.slice(0, scIdx).map((s, i) => `Scene ${i + 1}: ${s.panels.map((p) => p.scriptBeat).join(" -> ")}`).join(" | ")
    : "";

  const panelList = sc.panels
    .map((p, i) => `Panel ${i + 1} (${p.shot}, ${p.role}): ${p.desc}`)
    .join("\n");

  return [
    `Create a clean ${cols}x${rows} storyboard grid (${sc.panels.length} distinct equal panels) in ${S.fmt} aspect ratio with thin borders, reading left-to-right, top-to-bottom.`,
    `Storyboard Title: "${title}".`,
    `Main Subject / Product: "${subject}".`,
    rawScript ? `User Story Script: "${rawScript}".` : `Theme: "${title}" featuring "${subject}".`,
    `Current Scene: Scene ${scIdx + 1} of ${S.scenes.length} (${sc.phase}).`,
    refLocks.length ? `Uploaded Visual References:\n${refLocks.join("\n")}` : "",
    prevScenes
      ? `Avoid repeating earlier scenes (${prevScenes}). Progress forward to new moments:`
      : "Progress step by step across the panels:",
    panelList,
    `Art Style: ${st.p}.`,
    `STRICT RULE: NO text, NO words, NO letters, NO numbers, NO captions, NO UI elements, NO watermarks inside any panel.`,
    `Negative prompt: ${st.x}, text, letters, words, captions, watermarks`
  ].filter(Boolean).join("\n");
}
