import { useLocation } from 'react-router-dom';

const pageDetails = [
  { match: '/dashboard', title: 'Dashboard', description: 'A clear view of your warehouse assets.' },
  { match: '/assets/new', title: 'Add Asset', description: 'Register an asset and attach its photograph.' },
  { match: '/assets', title: 'All Assets', description: 'Search and review registered warehouse assets.' },
];

export default function TopNavigation() {
  const { pathname } = useLocation();
  const details =
    pageDetails.find(({ match }) =>
      match === '/assets' ? pathname === '/assets' : pathname.startsWith(match),
    ) ?? { title: 'Asset Details', description: 'Review asset information.' };

  return (
    <div className="hidden h-16 items-center border-b border-slate-200 bg-white px-10 lg:flex">
      <div>
        <p className="text-sm font-semibold text-slate-900">{details.title}</p>
        <p className="mt-0.5 text-xs text-slate-500">{details.description}</p>
      </div>
    </div>
  );
}
