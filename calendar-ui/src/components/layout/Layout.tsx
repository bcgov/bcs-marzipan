import { Outlet } from 'react-router-dom';
import { Suspense } from 'react';

import { useManagementTableViewportLayout } from '@/components/table/managementTableViewportRoutes';
import { LiveActivitySyncProvider } from '@/contexts/LiveActivitySyncProvider';
import { cn } from '@/lib/utils';

import { SidebarInset } from '../ui/sidebar';
import Header from './Header';
import { PageContainer } from './PageContainer';
import { Sidebar } from './Sidebar';

export const Layout = () => {
  const { isManagementTableViewport, isActivityListIndex } =
    useManagementTableViewportLayout();

  return (
    <LiveActivitySyncProvider>
      <Sidebar>
        <Header />
        <SidebarInset
          className={cn(
            'min-w-0 [scrollbar-gutter:stable_both-edges]',
            isManagementTableViewport
              ? 'flex min-h-0 flex-col overflow-hidden'
              : 'overflow-auto'
          )}
        >
          <Suspense
            fallback={
              <div className="text-muted-foreground flex min-h-[50vh] items-center justify-center">
                Loading…
              </div>
            }
          >
            <PageContainer
              className={cn(
                isManagementTableViewport && 'flex min-h-0 flex-1 flex-col',
                isActivityListIndex && 'pb-1'
              )}
            >
              <div
                className={cn(
                  isManagementTableViewport &&
                    'flex min-h-0 min-w-0 flex-1 flex-col'
                )}
              >
                <Outlet />
              </div>
            </PageContainer>
          </Suspense>
        </SidebarInset>
      </Sidebar>
    </LiveActivitySyncProvider>
  );
};
