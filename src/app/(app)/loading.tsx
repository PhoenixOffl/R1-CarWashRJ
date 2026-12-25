export default function AppLoading() {
  return (
    <main className="r-page-loading" aria-label="Loading page" role="status">
      <span className="r-page-loading-sr">Loading page…</span>
      <div className="r-page-loading-heading">
        <span className="r-page-loading-line r-page-loading-kicker" />
        <span className="r-page-loading-line r-page-loading-title" />
        <span className="r-page-loading-line r-page-loading-subtitle" />
      </div>
      <div className="r-page-loading-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="r-page-loading-card" key={index}>
            <span className="r-page-loading-line r-page-loading-card-icon" />
            <span className="r-page-loading-line r-page-loading-card-value" />
            <span className="r-page-loading-line r-page-loading-card-label" />
          </div>
        ))}
      </div>
      <div className="r-page-loading-wide">
        <span className="r-page-loading-line r-page-loading-wide-title" />
        <span className="r-page-loading-line r-page-loading-chart" />
      </div>
    </main>
  );
}
