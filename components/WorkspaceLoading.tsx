export default function WorkspaceLoading() {
  return (
    <main className="mystic-page state-page" aria-busy="true" aria-label="正在打开页面">
      <section className="state-panel state-loading" role="status" aria-live="polite">
        <span>玄枢正在整理</span>
        <h1>正在打开页面</h1>
        <div className="state-loading-line" aria-hidden="true" />
      </section>
    </main>
  );
}
