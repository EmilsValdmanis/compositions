// Layered on the shell and full-screen game overlays. Each layer uses the same
// horizon and image resources, including while switching orientation.
export function Coast() {
  return (
    <div className="coast" aria-hidden="true">
      <div className="coast-dusk" />
      <span className="coast-sun" />
      <div className="coast-night" />
    </div>
  );
}
