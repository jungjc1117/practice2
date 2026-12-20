(() => {
  const dash = window.KiwoomDash;

  const orgRankKospiAmt = {
    amt_qty_tp: "1",
    mrkt_tp: "001",
    orgn_tp: "9999",
    trde_tp: "1",
  };
  const orgRankKospiQty = {
    amt_qty_tp: "2",
    mrkt_tp: "001",
    orgn_tp: "9999",
    trde_tp: "1",
  };
  const orgRankKosdaqAmt = {
    amt_qty_tp: "1",
    mrkt_tp: "101",
    orgn_tp: "9999",
    trde_tp: "1",
  };
  const orgRankKosdaqQty = {
    amt_qty_tp: "2",
    mrkt_tp: "101",
    orgn_tp: "9999",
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
      throw new Error(`기관 상위 통신 에러: ${res.status}`);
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

  async function loadInstitutionRanks() {
    try {
      const token = await dash.fetchTokenByRole("key3");
      await dash.runRankTask(
        "kospi-org-amt-rank",
        "기관",
        () => fetchInvestorUpperData(token, orgRankKospiAmt, "key3"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "백만원"),
      );
      await dash.runRankTask(
        "kospi-org-qty-rank",
        "기관",
        () => fetchInvestorUpperData(token, orgRankKospiQty, "key3"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "주"),
      );
      await dash.runRankTask(
        "kosdaq-org-amt-rank",
        "기관",
        () => fetchInvestorUpperData(token, orgRankKosdaqAmt, "key3"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "백만원"),
      );
      await dash.runRankTask(
        "kosdaq-org-qty-rank",
        "기관",
        () => fetchInvestorUpperData(token, orgRankKosdaqQty, "key3"),
        (k, l, d) => buildInvestorTableModel(k, l, d, "주"),
      );
    } catch (err) {
      [
        "kospi-org-amt-rank",
        "kospi-org-qty-rank",
        "kosdaq-org-amt-rank",
        "kosdaq-org-qty-rank",
      ].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = `<div class="error">${err.message}</div>`;
      });
    }
  }

  dash.loadInstitutionRanks = loadInstitutionRanks;
})();
