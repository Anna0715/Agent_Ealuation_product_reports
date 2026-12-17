if (window.parent !== window && document.body.matches('[data-requirement-case]')) {
  document.body.classList.add('embedded-case');
}
/* Measure only this case's intrinsic body height; never grow with the iframe viewport. */
(()=>{let queued=false,last=0;const notify=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;const height=Math.ceil(document.body.getBoundingClientRect().height);if(height!==last){last=height;parent.postMessage({type:'agent-report:height',height},location.origin);}});};new ResizeObserver(notify).observe(document.body);addEventListener('load',notify);notify();})();
