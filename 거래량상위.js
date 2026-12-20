(() => {
  const dash = window.KiwoomDash;

  const baseVolParams = {
    mang_stk_incls: "16",
    crd_tp: "0",
    trde_qty_tp: "0",
    pric_tp: "0",
    trde_prica_tp: "0",
    mrkt_open_tp: "0",
    stex_tp: "3",
  };
  const volRankKospiAmt = { mrkt_tp: "001", sort_tp: "3", ...baseVolParams };
  const volRankKospiQty = { mrkt_tp: "001", sort_tp: "1", ...baseVolParams };
  const volRankKosdaqAmt = { mrkt_tp: "101", sort_tp: "3", ...baseVolParams };
  const volRankKosdaqQty = { mrkt_tp: "101", sort_tp: "1", ...baseVolParams };

  async function fetchTopVolumeData(token, params) {
    const res = await fetch(`${dash.MOCK_HOST}/api/dostk/rkinfo`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "api-id": "ka10030",
        "cont-yn": "N",
        "next-key": "",
      },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      if (res.status === 401) dash.invalidateToken("key4");
      throw new Error(`거래량상위 통신 에러: ${res.status}`);
    }
    const data = await res.json();
    return data.tdy_trde_qty_upper || [];
  }

  function buildVolumeRankTableModel(rankKey, label, rawData) {
    const columns = [
      { header: "등락률", align: "center" },
      { header: "거래량(주)", align: "right" },
      { header: "대금(백만)", align: "right" },
    ];
    const rowsByName = new Map();
    const list = rawData || [];

    const bodyHtml = list
      .map((item) => {
        const name = String(item.stk_nm || "").trim();
        const code = String(item.stk_cd || "").trim();
        const rawFlu = String(item.flu_rt || "").trim();
        const numFlu = dash.parseNetprps(rawFlu);
        const rateColor =
          numFlu > 0 ? "#d63031" : numFlu < 0 ? "#0984e3" : "#555";
        const displayFlu = rawFlu
          ? rawFlu.includes("%")
            ? rawFlu
            : `${rawFlu}%`
          : "-";
        const trdeQty = Math.round(dash.parseNetprps(item.trde_qty));
        const trdeAmt = Math.round(dash.parseNetprps(item.trde_amt));

        const cell0Html = `<span style="color:${rateColor};font-weight:bold;">${dash.escapeHtml(displayFlu)}</span>`;
        const cell1Html = `<span>${dash.escapeHtml(trdeQty.toLocaleString())}</span>`;
        const cell2Html = `<span style="font-weight:500;">${dash.escapeHtml(trdeAmt.toLocaleString())}</span>`;

        if (name)
          rowsByName.set(name, {
            code,
            name,
            cells: [cell0Html, cell1Html, cell2Html],
          });

        return `
          <tr data-code="${dash.escapeHtml(code)}" data-name="${dash.escapeHtml(name)}">
            <td><strong>${dash.escapeHtml(name || "-")}</strong></td>
            <td style="color:${rateColor};font-weight:bold;text-align:center;">${dash.escapeHtml(displayFlu)}</td>
            <td style="text-align:right;">${dash.escapeHtml(trdeQty.toLocaleString())}</td>
            <td style="text-align:right;padding-right:4px;font-weight:500;">${dash.escapeHtml(trdeAmt.toLocaleString())}</td>
          </tr>
        `;
      })
      .join("");

    dash.rankTableStore.set(rankKey, { label, columns, rowsByName });
    if (!list.length) return `<div class="table-empty">조회 데이터 없음.</div>`;

    return `
      <div class="table-wrapper">
        <table class="rank-table rank-table-4">
          <thead>
            <tr>
              <th>종목명</th>
              <th style="text-align:center;">등락률</th>
              <th style="text-align:right;">거래량(주)</th>
              <th style="text-align:right;padding-right:4px;">대금(백만)</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function loadVolumeRanks() {
    try {
      const token = await dash.fetchTokenByRole("key4");
      const kpVolAmt = await dash.runRankTask(
        "kospi-vol-amt-rank",
        "거래",
        () => fetchTopVolumeData(token, volRankKospiAmt),
        buildVolumeRankTableModel,
      );
      await dash.runRankTask(
        "kospi-vol-qty-rank",
        "거래",
        () => fetchTopVolumeData(token, volRankKospiQty),
        buildVolumeRankTableModel,
      );
      await dash.runRankTask(
        "kosdaq-vol-amt-rank",
        "거래",
        () => fetchTopVolumeData(token, volRankKosdaqAmt),
        buildVolumeRankTableModel,
      );
      await dash.runRankTask(
        "kosdaq-vol-qty-rank",
        "거래",
        () => fetchTopVolumeData(token, volRankKosdaqQty),
        buildVolumeRankTableModel,
      );

      const first = kpVolAmt[0];
      return first ? { code: first.stk_cd, name: first.stk_nm } : null;
    } catch (err) {
      [
        "kospi-vol-amt-rank",
        "kospi-vol-qty-rank",
        "kosdaq-vol-amt-rank",
        "kosdaq-vol-qty-rank",
      ].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error">${err.message}</div>`;
      });
      return null;
    }
  }

  dash.loadVolumeRanks = loadVolumeRanks;
})();
