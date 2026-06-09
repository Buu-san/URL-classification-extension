// =====================
// MOCK API
// =====================

function unwrapURL(url) {
    try {
        const parsed = new URL(url);
        // Facebook redirect
        if (parsed.hostname.includes("facebook.com") && parsed.searchParams.has("u")) {
            return decodeURIComponent(parsed.searchParams.get("u"));
        }
        // Google redirect
        if (parsed.hostname === "www.google.com" && parsed.pathname === "/url") {
            return decodeURIComponent(parsed.searchParams.get("q") || url);
        }
        if (parsed.hostname.includes("tiktok.com") && parsed.searchParams.has("target")) {
            return decodeURIComponent(parsed.searchParams.get("target"));
        }        
    } catch {
        return url;
    }
    return url;
}

async function predictURL(url) {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: "predict", url }, (response) => {
            resolve(response);
        });
    });
}
// =====================
// TOOLTIP
// =====================
const tooltip = document.createElement("div");
tooltip.id = "url-shield-tooltip";
tooltip.style.display = "none";
document.body.appendChild(tooltip);

function showTooltip(x, y, result) {
    const isMalicious = result.label === "malicious";
    tooltip.className = isMalicious ? "shield-danger" : "shield-safe";
    tooltip.innerHTML = `
        <span class="shield-icon">${isMalicious ? "⚠️" : "✅"}</span>
        <span class="shield-label">${isMalicious ? "MALICIOUS" : "SAFE"}</span>
        <span class="shield-confidence">Confidence: ${(result.confidence * 100).toFixed(1)}%</span>
    `;

    // Hiện tạm để lấy kích thước thật
    tooltip.style.display = "flex";
    tooltip.style.left = "-9999px";
    tooltip.style.top = "-9999px";

    const tooltipH = tooltip.offsetHeight;
    const tooltipW = tooltip.offsetWidth;
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;

    // Tính vị trí: mặc định hiện phía dưới-phải chuột
    let top  = y + 12;
    let left = x + 12;

    // Nếu bị tràn xuống dưới → hiện phía trên chuột
    if (top + tooltipH > viewportH) {
        top = y - tooltipH - 8;
    }

    // Nếu bị tràn sang phải → hiện phía trái chuột
    if (left + tooltipW > viewportW) {
        left = x - tooltipW - 8;
    }

    tooltip.style.left = `${left}px`;
    tooltip.style.top  = `${top}px`;
}

function hideTooltip() {
  tooltip.style.display = "none";
}

// =====================
// HOVER DETECTION
// =====================
document.addEventListener("mouseover", async (e) => {
    const link = e.target.closest("a");

    if (!link || !link.href || !link.href.startsWith("http")) {
        hideTooltip();
        return;
    }

    const realURL = unwrapURL(link.href);

    if (realURL.includes(window.location.hostname)) {
        hideTooltip();
        return;
    }

    const result = await predictURL(realURL);
    console.log("result:", result);
    showTooltip(e.clientX, e.clientY, result);
});

document.addEventListener("mousemove", (e) => {
    if (tooltip.style.display === "flex") {
        const tooltipH = tooltip.offsetHeight;
        const tooltipW = tooltip.offsetWidth;

        let top  = e.clientY + 12;
        let left = e.clientX + 12;

        if (top + tooltipH > window.innerHeight) top = e.clientY - tooltipH - 8;
        if (left + tooltipW > window.innerWidth)  left = e.clientX - tooltipW - 8;

        tooltip.style.left = `${left}px`;
        tooltip.style.top  = `${top}px`;
    }
});

document.addEventListener("mouseout", (e) => {
    if (!e.target.closest("a")) hideTooltip();
});

// =====================
// SCAN TEXT LINKS (plain text URLs in posts/comments)
// =====================
const URL_REGEX = /https?:\/\/[^\s"'<>]+/g;

function extractTextLinks(node) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const urls = [];
    let textNode;
    while (textNode = walker.nextNode()) {
        const matches = textNode.textContent.match(URL_REGEX);
        if (matches) urls.push(...matches);
    }
    return urls;
}

function scanNewNode(node) {
    if (node.nodeType !== 1) return;

    // Tìm tất cả text nodes chứa URL
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let textNode;
    while (textNode = walker.nextNode()) {
        const text = textNode.textContent;
        if (!URL_REGEX.test(text)) continue;
        URL_REGEX.lastIndex = 0;

        // Wrap URL thành thẻ <a> để hover detection bắt được
        const parent = textNode.parentNode;
        if (!parent || parent.tagName === "A") continue;

        const newHTML = text.replace(URL_REGEX, (match) => {
            return `<a href="${match}" style="color:inherit;text-decoration:underline dotted;" data-cyberurl="1">${match}</a>`;
        });

        const span = document.createElement("span");
        span.innerHTML = newHTML;
        parent.replaceChild(span, textNode);
    }
}

// =====================
// MUTATION OBSERVER
// =====================
const observer = new MutationObserver((mutations) => {
    mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => scanNewNode(node));
    });
});

observer.observe(document.body, { childList: true, subtree: true });