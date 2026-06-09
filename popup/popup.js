async function predictURL(url) {
  const res = await fetch("http://127.0.0.1:8000/predict/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url })
  });
  return await res.json();
}

document.addEventListener("DOMContentLoaded", async () => {
  // Lấy URL tab hiện tại
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab.url;

  // Hiển thị URL
  document.getElementById("current-url").textContent = url;

  // Predict
  const result = await predictURL(url);
  const isMalicious = result.label === "malicious";

  const box = document.getElementById("result-box");
  box.className = `result ${isMalicious ? "danger" : "safe"}`;
  box.innerHTML = `
    <span class="result-icon">${isMalicious ? "⚠️" : "✅"}</span>
    <div class="result-info">
      <div class="label">${isMalicious ? "MALICIOUS" : "SAFE"}</div>
      <div class="confidence">Confidence: ${(result.confidence * 100).toFixed(1)}%</div>
    </div>
  `;
});