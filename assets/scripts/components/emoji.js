'use strict';
// Fast pre-check for Unicode emoji (pictographs, regional indicator flag pairs and keycaps, which are
// an ordinary digit followed by U+20E3). Lets us skip
// twemoji's full DOM traversal and regex sweep on the ~99% of DOM nodes and mutations that contain
// only Latin/CJK/numeric text (cards, counters, sliders, activity cells, license blocks).
const EMOJI_QUICK_RE = /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u20E3]/u;

// Element tags that never contain renderable text emojis
const EMOJI_SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "IMG", "PRE", "CODE", "TEXTAREA", "INPUT"]);

const TWEMOJI_OPTIONS = {
    folder: 'svg',
    ext: '.svg',
    attributes: () => ({ crossorigin: 'anonymous' })
};

/**
 * Replaces Unicode emojis under `root` with Twitter Emoji (Twemoji) SVG images. Pre-checks text
 * with EMOJI_QUICK_RE so subtrees containing no emoji return immediately without invoking twemoji.
 * @param {Node} root - The root element to parse
 */
function parseEmojis(root)
{
    if (!window.twemoji || root.nodeType !== Node.ELEMENT_NODE)
        return;
    if (root instanceof SVGElement || EMOJI_SKIP_TAGS.has(root.tagName))
        return;
    if (!EMOJI_QUICK_RE.test(root.textContent))
        return;

    window.twemoji.parse(root, TWEMOJI_OPTIONS);
}

/**
 * Initializes universal Twemoji replacement across the site, parsing only initial subtrees that
 * actually contain an emoji and observing dynamically added nodes without re-walking document.body.
 */
function initEmojiReplacement()
{
    if (!window.twemoji)
    {
        console.warn("Twemoji library not loaded; falling back to native emojis.");
        return;
    }

    // Parse top-level body children selectively so huge emoji-free sections (e.g. 62 KB licenses
    // <main> or large deck grids) are skipped in O(1) by the quick check instead of walked node by node
    for (let child = document.body.firstElementChild; child !== null; child = child.nextElementSibling)
        parseEmojis(child);

    // Watch for dynamically added content. Parse each matching added element directly (rather than
    // mutation.target, which is document.body whenever any modal/toast/floating label is appended
    // and previously forced a full-document DOM walk on every single append). Fall back to
    // mutation.target ONLY when a bare text node containing an emoji is added.
    const observer = new MutationObserver((mutations) => {
        const targets = new Set();
        for (let i = 0; i < mutations.length; i++)
        {
            const mutation = mutations[i];
            if (mutation.type !== 'childList' || mutation.addedNodes.length === 0)
                continue;
            const parent = mutation.target;
            if (parent instanceof SVGElement || (parent.nodeType === Node.ELEMENT_NODE && EMOJI_SKIP_TAGS.has(parent.tagName)))
                continue;

            const added = mutation.addedNodes;
            for (let j = 0; j < added.length; j++)
            {
                const node = added[j];
                if (node.nodeType === Node.ELEMENT_NODE)
                {
                    if (node instanceof SVGElement || EMOJI_SKIP_TAGS.has(node.tagName))
                        continue;
                    if (EMOJI_QUICK_RE.test(node.textContent))
                        targets.add(node);
                }
                else if (node.nodeType === Node.TEXT_NODE)
                {
                    if (EMOJI_QUICK_RE.test(node.nodeValue))
                        targets.add(parent);
                }
            }
        }

        if (targets.size === 0)
            return;

        for (const target of targets)
        {
            // Skip any target already covered by an ancestor in the same batch
            let covered = false;
            for (let p = target.parentNode; p !== null; p = p.parentNode)
            {
                if (targets.has(p))
                {
                    covered = true;
                    break;
                }
            }
            if (!covered)
                window.twemoji.parse(target, TWEMOJI_OPTIONS);
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}
