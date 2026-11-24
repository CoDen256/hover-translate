// The capture shortcut (Alt+Shift+C) and context-menu item carry no cursor
// position of their own — this tracks the last known pointer position so
// the inline capture surface (design C3) can anchor itself near the
// invocation point when there is no text selection to anchor to instead.
export const pointerPosition = { x: 0, y: 0 };

function update(event: MouseEvent): void {
  pointerPosition.x = event.clientX;
  pointerPosition.y = event.clientY;
}

document.addEventListener("mousemove", update, { passive: true });
document.addEventListener("contextmenu", update, { passive: true });
