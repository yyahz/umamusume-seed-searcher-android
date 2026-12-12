(() => {
  const parentOrigin = 'https://game.bilibili.com';
  const dialog = document.querySelector('#detail-dialog');
  const input = document.querySelector('#skill-input');
  const options = document.querySelector('#skill-options');
  const update = () => parent.postMessage({
    type: 'uma-hints-overlay', open: dialog.open || !options.hidden
  }, parentOrigin);
  // Card images can fail independently. Only the dialog and suggestions affect Back.
  const overlays = new MutationObserver(update);
  overlays.observe(dialog, {attributes:true, attributeFilter:['open']});
  overlays.observe(options, {attributes:true, attributeFilter:['hidden']});

  // A completed suggestion or Enter search should dismiss the soft keyboard too.
  new MutationObserver(() => {
    if (!input.value && options.hidden) input.blur();
  }).observe(document.querySelector('#skill-feedback'), {childList:true});

  window.addEventListener('message', event => {
    if (event.origin !== parentOrigin || event.source !== parent || event.data?.type !== 'uma-hints-back') return;
    if (dialog.open) dialog.close();
    else input.blur();
    update();
  });
})();
