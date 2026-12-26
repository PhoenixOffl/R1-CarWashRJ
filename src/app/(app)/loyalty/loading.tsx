export default function LoyaltyLoading() {
  return (
    <main className="r-page-loading loyalty-page-loading" aria-label="Loading loyalty" role="status">
      <span className="r-page-loading-sr">Loading loyalty…</span>
      <div className="r-page-loading-heading">
        <span className="r-page-loading-line r-page-loading-kicker loyalty-loading-kicker" />
        <span className="r-page-loading-line r-page-loading-title" />
        <span className="r-page-loading-line r-page-loading-subtitle" />
      </div>

      <div className="loyalty-loading-stats">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="r-page-loading-card" key={index}>
            <span className="r-page-loading-line r-page-loading-card-icon" />
            <span className="r-page-loading-line r-page-loading-card-value" />
            <span className="r-page-loading-line r-page-loading-card-label" />
          </div>
        ))}
      </div>

      <div className="loyalty-loading-toolbar">
        <span className="r-page-loading-line loyalty-loading-search" />
        <span className="r-page-loading-line loyalty-loading-action" />
      </div>

      <div className="loyalty-loading-customers">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="r-page-loading-card loyalty-loading-customer-card" key={index}>
            <span className="r-page-loading-line loyalty-loading-line-short" />
            <span className="r-page-loading-line loyalty-loading-line-medium" />
            <span className="r-page-loading-line loyalty-loading-line-full" />
            <span className="r-page-loading-line loyalty-loading-line-full" />
          </div>
        ))}
      </div>

      <div className="r-page-loading-wide loyalty-loading-wide">
        <span className="r-page-loading-line loyalty-loading-line-medium" />
        <span className="r-page-loading-line loyalty-loading-line-full" />
      </div>
    </main>
  );
}
