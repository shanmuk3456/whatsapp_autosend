import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/UI';

export const NotFound: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center text-center py-20 px-4">
      <div className="w-20 h-20 rounded-full bg-surface-variant flex items-center justify-center mb-md text-on-surface-variant">
        <span className="material-symbols-outlined text-[48px]">error</span>
      </div>
      <h2 className="font-display-lg text-display-lg text-on-surface mb-xs">404</h2>
      <h3 className="font-headline-md text-headline-md text-on-surface mb-sm">Page Not Found</h3>
      <p className="font-body-md text-body-md text-on-surface-variant max-w-md mb-lg">
        The administration console page you are looking for does not exist or has been moved.
      </p>
      <Link to="/">
        <Button variant="primary" icon="home">
          Back to Dashboard
        </Button>
      </Link>
    </div>
  );
};
export default NotFound;
