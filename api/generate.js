function buildScenes() {
  const totalScenes = Math.max(1, Math.ceil(S.dur / S.sceneDur));
  const panelsPerScene = S.subMode === "auto" ? (S.sceneDur >= 10 ? 4 : 2) : Number(S.subMode);
  const totalPanelsNeeded = totalScenes * panelsPerScene;

  const titleVal = ($("sbTitle").value || "").trim();
  const subjVal = ($("subject").value || "").trim() || "produk utama";
  const rawScript = ($("script").value || "").trim();

  const charDesc = S.refs.char1
    ? `${(S.refs.char1Name || "").trim() || "karakter sesuai foto referensi"} (mengikuti foto referensi karakter)`
    : ((S.refs.char1Name || "").trim() || "karakter utama");
  const propDesc = S.refs.prop
    ? `${(S.refs.propName || "").trim() || subjVal} (mengikuti foto referensi produk)`
    : ((S.refs.propName || "").trim() || subjVal);
  const bgDesc = S.refs.bg
    ? `${(S.refs.bgName || "").trim() || "latar sesuai foto referensi"} (mengikuti foto referensi latar)`
    : ((S.refs.bgName || "").trim() || "pencahayaan natural bersih");

  const combinedText = [titleVal, rawScript].filter(Boolean).join(". ").toLowerCase();
  const isSkincareReview = /skincare|serum|wajah|glowing|kulit/.test(combinedText);

  let rawParts = rawScript
    ? rawScript.split(/[\n.!?]+/).map((s) => s.trim()).filter(Boolean)
    : [];

  let baseSequence;
  if (rawParts.length >= totalPanelsNeeded) {
    baseSequence = rawParts.slice(0, totalPanelsNeeded).map((part) => ({
      text: `${part} — subjek: ${propDesc}, pemeran: ${charDesc}, latar: ${bgDesc}`,
      vo: part
    }));
  } else if (isSkincareReview) {
    const skincareSteps = [
      {
        label: "Membuka kemasan & memperlihatkan produk",
        vo: `Kita mulai review ${titleVal || subjVal}, buka kemasannya dulu.`
      },
      {
        label: "Menunjukkan tekstur & aplikator/tetesan serum",
        vo: `Tekstur ${propDesc} terasa ringan dan mudah meresap.`
      },
      {
        label: "Mengoleskan & meratakan ke area wajah dengan lembut",
        vo: `Saat dipakai di wajah, rasanya nyaman dan tidak lengket.`
      },
      {
        label: "Hasil akhir kulit wajah tampak lebih segar & terawat",
        vo: `Hasilnya kulit terlihat lebih segar, lembap, dan terawat.`
      },
      {
        label: "Menunjukkan kembali kemasan produk berdampingan dengan ekspresi puas",
        vo: `Cocok banget untuk perawatan harian yang praktis.`
      },
      {
        label: "Penutup ringkas dengan tampilan akhir yang bersih & natural",
        vo: `Ini dia hasil pemakaian ${propDesc} dari awal sampai selesai.`
      }
    ];
    const lead = rawParts.length ? `${rawParts.join(" — ")} — ` : "";
    baseSequence = Array.from({ length: totalPanelsNeeded }, (_, i) => {
      const stp = skincareSteps[i % skincareSteps.length];
      return {
        text: `${lead}${stp.label} untuk ${titleVal || subjVal} (${propDesc}) bersama ${charDesc}, latar ${bgDesc}`,
        vo: i < rawParts.length ? rawParts[i] : stp.vo
      };
    });
  } else {
    const topic = titleVal || subjVal;
    const generalSteps = [
      "Pembukaan memperlihatkan konteks utama",
      "Tahap awal mempersiapkan objek/subjek",
      "Proses inti tindakan secara jelas",
      "Detail bagian penting dari dekat",
      "Perkembangan lanjutan yang konsisten",
      "Hasil akhir dan penutup yang rapi"
    ];
    const lead = rawParts.length ? `${rawParts.join(" — ")} — ` : "";
    baseSequence = Array.from({ length: totalPanelsNeeded }, (_, i) => {
      const stp = generalSteps[i % generalSteps.length];
      return {
        text: `${lead}${stp} pada "${topic}" dengan ${propDesc}, ${charDesc}, latar ${bgDesc}`,
        vo: i < rawParts.length ? rawParts[i] : `${stp} (${topic})`
      };
    });
  }

  const shots = ["Medium Shot", "Close-Up", "Detail Macro", "Medium Shot", "Close-Up", "Wide Shot"];

  S.scenes = Array.from({ length: totalScenes }, (_, scIdx) => {
    const start = scIdx * panelsPerScene;
    const slice = baseSequence.slice(start, start + panelsPerScene).map((item, idx) => ({
      shot: shots[(start + idx) % shots.length],
      desc: item.text,
      vo: item.vo
    }));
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
  const titleVal = ($("sbTitle").value || "").trim() || "Storyboard";
  const subjVal = ($("subject").value || "").trim() || "main subject";
  const scriptVal = ($("script").value || "").trim();

  const refLines = [];
  if (S.refs.char1) {
    refLines.push(`Character reference uploaded (${(S.refs.char1Name || "").trim() || "person in uploaded character image"}): keep the exact same person/outfit identity across every panel in this scene.`);
  }
  if (S.refs.prop) {
    refLines.push(`Product reference uploaded (${(S.refs.propName || "").trim() || subjVal}): keep the exact same product bottle/packaging appearance across every panel.`);
  }
  if (S.refs.bg) {
    refLines.push(`Background reference uploaded (${(S.refs.bgName || "").trim() || "setting in uploaded background image"}): match this environment consistently.`);
  }

  const prevSummary = scIdx > 0
    ? S.scenes[scIdx - 1].panels.map((p) => p.desc).join("; ")
    : "";

  const panelLines = sc.panels.map((p, idx) =>
    `Panel ${idx + 1} (${p.shot}): ${p.desc}`
  ).join("\n");

  return [
    `Create a clean ${cols}x${rows} storyboard grid (${sc.panels.length} distinct equal panels) in ${S.fmt} aspect ratio with thin dark borders, reading left-to-right, top-to-bottom.`,
    `Storyboard Title: ${titleVal}.`,
    `Main Subject / Product: ${subjVal}.`,
    scriptVal ? `Script Flow: ${scriptVal}.` : "",
    refLines.length ? `Visual References:\n${refLines.join("\n")}` : "",
    `Art Style: ${st.p}.`,
    prevSummary
      ? `STRICT CONTINUITY: Do NOT repeat actions from previous scene (${prevSummary}). Each panel must show the next distinct moment:`
      : "Show a clear step-by-step chronological progression across all panels:",
    panelLines,
    `STRICT RULES: NO text, NO words, NO letters, NO numbers, NO captions, NO UI buttons, NO watermarks, and NO unrelated gadgets/props not mentioned in the script.`,
    `Negative prompt: ${st.x}, text, letters, words, captions, tablet, smartphone, watermark`
  ].filter(Boolean).join("\n");
}
