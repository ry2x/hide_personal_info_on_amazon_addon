const SCRIPT_ID = 'amazon-hide-style';
let updateQueue = Promise.resolve();

function isSameScript(existing, target) {
    const sameArray = (a = [], b = []) =>
        a.length === b.length && a.every((v, i) => v === b[i]);
    return (
        existing.runAt === target.runAt &&
        sameArray(existing.matches, target.matches) &&
        sameArray(existing.css, target.css)
    );
}

// CSSを登録(すでに登録済みの場合は差分があるときのみ最新の matches 等で更新)
async function registerScript() {
    const script = {
        id: SCRIPT_ID,
        matches: browser.runtime.getManifest().host_permissions,
        css: ['css/main.css'],
        runAt: 'document_start',
    };
    try {
        const existing = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
        if (existing.length > 0) {
            if (!isSameScript(existing[0], script)) {
                await browser.scripting.updateContentScripts([script]);
            }
        } else {
            await browser.scripting.registerContentScripts([script]);
        }
    } catch (e) {
        console.error('Error while processing registerScript:', e);
    }
}

// CSSの登録を解除
async function unregisterScript() {
    try {
        const existing = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
        if (existing.length > 0) {
            await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
        }
    } catch (e) {
        console.error('Error while processing unregisterScript:', e);
    }
}

// storage の状態により更新を行う(競合を防ぐため直列化)
function updateScripting() {
    updateQueue = updateQueue.then(async () => {
        try {
            const { isEnabled } = await browser.storage.local.get({ isEnabled: true });
            if (isEnabled) {
                await registerScript();
            } else {
                await unregisterScript();
            }
        } catch (e) {
            console.error('Error while processing updateScripting:', e);
        }
    });
    return updateQueue;
}

// --- Event Listeners ---

// インストール時にデフォルト状態を設定し、アップデート時も最新の登録内容を反映
browser.runtime.onInstalled.addListener(async (details) => {
    try {
        if (details.reason === 'install') {
            await browser.storage.local.set({ isEnabled: true });
        }
        await updateScripting();
    } catch (e) {
        console.error('Error while processing onInstalled:', e);
    }
});

// ブラウザ起動時にスクリプトの状態を更新
browser.runtime.onStartup.addListener(updateScripting);

// ユーザーがポップアップで状態を変更したとき状態を更新
browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && 'isEnabled' in changes) {
        updateScripting();
    }
});

// 初回実行
updateScripting();
