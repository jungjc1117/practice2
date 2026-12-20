(() => {
  const dash = window.KiwoomDash;

  const forRankKospiAmt = {
    amt_qty_tp: "1",
    mrkt_tp: "001",
    orgn_tp: "9000",
    trde_tp: "1",
  };
  const forRankKospiQty = {
    amt_qty_tp: "2",
    mrkt_tp: "001",
    orgn_tp: "9000",
    trde_tp: "1",
  };
  const forRankKosdaqAmt = {
    amt_qty_tp: "1",
    mrkt_tp: "101",
    orgn_tp: "9000",
    trde_tp: "1",
  };
  const forRankKosdaqQty = {
    amt_qty_tp: "2",
    mrkt_tp: "101",
    orgn_tp: "9000",
    trde_tp: "1",
  };

  async function fetchInvestorUpperData(token, params, role) {
    const res = await fetch(`${dash.MOCK_HOST}/api/dostk/rkinfo`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        authorization: `Bearer ${token}`,
        "api-id": "ka10065",
        "cont-yn": "N",
        "next-key": "",
      },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      if (res.status === 401 && role) dash.invalidateToken(role);
      throw new Error(`외국인 상위 통신 에러: ${res.status}`);
    }
    const data = await res.json();
    return data.opmr_invsr_trde_upper || [];
  }

  function buildInvestorTableModel(
    rankKey,
    label,
    rawData,
    unitLabel = "백만원",
  ) {
    const h1 = `순매수(${unitLabel})`;
    const columns = [{ header: h1, align: "center" }];
    const rowsByName = new Map();
    const list = rawData || [];

    const bodyHtml = list
      .map((item) => {
        const name = String(item.stk_nm || "").trim();
        const code = String(item.stk_cd || "").trim();
        const netVal = dash.parseNetprps(item.netslmt);
        const netColor =
          netVal > 0 ? "#d63031" : netVal < 0 ? "#0984e3" : "#555";
        const netPrefix = netVal > 0 ? "+" : "";
        const netText = `${netPrefix}${Math.round(netVal).toLocaleString()}`;
        const cell0Html = `<span style="color:${netColor};font-weight:bold;">${dash.escapeHtml(netText)}</span>`;

        if (name) rowsByName.set(name, { code, name, cells: [cell0Html] });

        return `
          <tr data-code="${dash.escapeHtml(code)}" data-name="${dash.escapeHtml(name)}">
            <td><strong>${dash.escapeHtml(name || "-")}</strong></td>
            <td style="color:${netColor};font-weight:bold;text-align:center;padding-right:4px;">${dash.escapeHtml(netText)}</td>
          </tr>
        `;
      })
      .join("");

    dash.rankTableStore.set(rankKey, { label, columns, rowsByName });
    if (!list.length) return `<div class="table-empty">조회 데이터 없음.</div>`;

    return `
      <div class="table-wrapper">
        <table class="rank-table rank-table-2">
          <thead>
            <tr>
              <th>종목명</th>
              <th style="text-align:center;padding-right:4px;">${dash.escapeHtml(h1)}</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function loadForeignRanks() {
    try {
      const token = await dash.fetchTokenByRole("key2");
      await dash.runRankTask(
        "kospi-for-amt-rank",
        "외국인",
        () => fetchInvestorUpperData(token, forRankKospiAmt, "key2"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "백만원"),
      );
      await dash.runRankTask(
        "kospi-for-qty-rank",
        "외국인",
        () => fetchInvestorUpperData(token, forRankKospiQty, "key2"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "주"),
      );
      await dash.runRankTask(
        "kosdaq-for-amt-rank",
        "외국인",
        () => fetchInvestorUpperData(token, forRankKosdaqAmt, "key2"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "백만원"),
      );
      await dash.runRankTask(
        "kosdaq-for-qty-rank",
        "외국인",
        () => fetchInvestorUpperData(token, forRankKosdaqQty, "key2"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "주"),
      );
    } catch (err) {
      [
        "kospi-for-amt-rank",
        "kospi-for-qty-rank",
        "kosdaq-for-amt-rank",
        "kosdaq-for-qty-rank",
      ].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error">${err.message}</div>`;
      });
    }
  }

  dash.loadForeignRanks = loadForeignRanks;
})();
