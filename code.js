// Spacing Overlay — shows gaps and paddings for selected auto-layout frames.
// Works in Dev Mode (read-only). Only processes the user's current selection.

figma.showUI(__html__, { width: 960, height: 720 });

async function collectOne(root) {
  const rootBox = root.absoluteBoundingBox;
  if (!rootBox) return null;

  const items = [];

  function walk(node) {
    if (node.layoutMode && node.layoutMode !== 'NONE') {
      const box = node.absoluteBoundingBox;
      if (box) {
        const childBoxes = ('children' in node)
          ? node.children
              .filter(c => c.visible !== false)
              .map(c => {
                const cb = c.absoluteBoundingBox;
                return cb ? {
                  x: cb.x - rootBox.x,
                  y: cb.y - rootBox.y,
                  w: cb.width,
                  h: cb.height
                } : null;
              })
              .filter(Boolean)
          : [];

        items.push({
          name: node.name,
          x: box.x - rootBox.x,
          y: box.y - rootBox.y,
          w: box.width,
          h: box.height,
          direction: node.layoutMode,
          gap: typeof node.itemSpacing === 'number' ? node.itemSpacing : 0,
          pt: node.paddingTop || 0,
          pr: node.paddingRight || 0,
          pb: node.paddingBottom || 0,
          pl: node.paddingLeft || 0,
          children: childBoxes
        });
      }
    }
    if ('children' in node) {
      for (const c of node.children) walk(c);
    }
  }

  walk(root);

  let image = null;
  try {
    image = await root.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 2 } });
  } catch (e) {
    // export may fail on some nodes — just skip image
  }

  return {
    name: root.name,
    width: rootBox.width,
    height: rootBox.height,
    image,
    items
  };
}

async function update() {
  const sel = figma.currentPage.selection;
  if (!sel || sel.length === 0) {
    figma.ui.postMessage({ type: 'empty' });
    return;
  }
  const frames = [];
  for (const node of sel) {
    const data = await collectOne(node);
    if (data) frames.push(data);
  }
  figma.ui.postMessage({ type: 'render', frames });
}

// Codegen: fires on every node selection in Dev Mode Code tab
try {
  figma.codegen.on('generate', async ({ node }) => {
    const data = await collectOne(node);
    if (data) {
      figma.ui.postMessage({ type: 'render', frames: [data] });
    }

    if (!data || data.items.length === 0) {
      return [{ title: 'Spacing', code: 'No auto-layout found', language: 'PLAINTEXT' }];
    }

    const lines = data.items.map(it => {
      const pad = (it.pt || it.pr || it.pb || it.pl)
        ? ` padding: ${it.pt} ${it.pr} ${it.pb} ${it.pl}`
        : '';
      const gap = it.gap ? ` gap: ${it.gap}` : '';
      return `${it.name} (${it.direction})${gap}${pad}`;
    });

    return [{ title: 'Spacing', code: lines.join('\n'), language: 'PLAINTEXT' }];
  });
} catch (e) {
  // codegen not available in this context
}

figma.on('selectionchange', update);
update();
