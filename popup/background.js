chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "predict") {
        fetch("http://127.0.0.1:8000/predict", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: message.url })
        })
        .then(res => res.json())
        .then(data => sendResponse(data))
        .catch(err => sendResponse({ error: err.message }));

        return true; // giữ channel mở cho async
    }
});