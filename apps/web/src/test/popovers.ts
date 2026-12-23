// jsdom hides [popover] but has no browser top layer or scrolling.
if (!("showPopover" in HTMLElement.prototype)) {
  Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  const stylesheet = document.createElement("style");
  stylesheet.textContent = "[popover][data-open] { display: block }";
  document.head.append(stylesheet);
}
if (!("getAnimations" in Element.prototype)) {
  Object.assign(Element.prototype, { getAnimations: () => [] });
}
if (!("scrollIntoView" in Element.prototype)) {
  Object.assign(Element.prototype, { scrollIntoView() {} });
}
