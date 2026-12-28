// Both the color scheme and reduced motion subscriptions retain their media query for the window's lifetime.
export const dark = Object.assign(new window.EventTarget(), { matches: false });
export const motion = Object.assign(new window.EventTarget(), { matches: false });
