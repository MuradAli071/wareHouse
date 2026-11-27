import { useEffect, useState } from 'react';
import { Boxes, CalendarDays, Layers3, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import AssetTable from '../components/assets/AssetTable.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import PageHeading from '../components/common/PageHeading.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import {
  checkApiHealth,
  fetchAssets,
  fetchDashboardSummary,
  getApiErrorMessage,
} from '../services/api/assetApi.js';

export default function DashboardPage() {
  const [assets, setAssets] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState('checking');
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError('');
    setConnection('checking');

    checkApiHealth({ signal: controller.signal })
      .then(() => {
        if (active) {
          setConnection('connected');
        }
      })
      .catch(() => {
        if (active) {
          setConnection('unavailable');
        }
      });

    Promise.all([
      fetchDashboardSummary({ signal: controller.signal }),
      fetchAssets({ page: 1, limit: 5, signal: controller.signal }),
    ])
      .then(([dashboardSummary, result]) => {
        if (active) {
          setSummary(dashboardSummary);
          setAssets(result.assets);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setSummary(null);
          setAssets([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadVersion]);

  return (
    <>
      <PageHeading
        description="A clear overview of registered warehouse equipment."
        title="Warehouse Overview"
        actions={
          <>
            <span
              aria-live="polite"
              className={`hidden items-center rounded-full px-3 py-1.5 text-xs font-medium sm:inline-flex ${
                connection === 'connected'
                  ? 'bg-emerald-50 text-emerald-700'
                  : connection === 'unavailable'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {connection === 'connected'
                ? 'Backend connected'
                : connection === 'unavailable'
                  ? 'Backend unavailable'
                  : 'Checking backend'}
            </span>
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              to="/assets/new"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Add Asset
            </Link>
          </>
        }
      />

      <section aria-label="Asset summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <SummaryCard
          description="Total records reported by the backend."
          icon={Boxes}
          label="Total Assets"
          value={summary?.totalAssets ?? '—'}
        />
        <SummaryCard
          description="Count for the current warehouse-local day."
          icon={CalendarDays}
          label="Assets Added Today"
          value={summary?.assetsAddedToday ?? '—'}
        />
        <SummaryCard
          description="Distinct categories across all asset records."
          icon={Layers3}
          label="Asset Categories"
          value={summary?.categoryCount ?? '—'}
        />
      </section>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Assets</h2>
            <p className="mt-1 text-sm text-slate-500">The latest assets registered in your warehouse.</p>
          </div>
          <Link
            className="mt-2 inline-flex min-h-10 w-fit items-center rounded-md text-sm font-medium text-blue-700 hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 sm:mt-0"
            to="/assets"
          >
            View all assets
          </Link>
        </div>
        {loading ? (
          <LoadingState label="Loading recent assets" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReloadVersion((value) => value + 1)} />
        ) : assets.length > 0 ? (
          <AssetTable assets={assets} />
        ) : (
          <EmptyState
            action={<EmptyStateAction />}
            description="There are no registered assets yet. Add the first asset to see it here."
            title="No asset records to show"
          />
        )}
      </section>
    </>
  );
}

function EmptyStateAction() {
  return (
    <Link
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
      to="/assets/new"
    >
      <Plus aria-hidden="true" className="h-4 w-4" />
      Register an asset
    </Link>
  );
}
