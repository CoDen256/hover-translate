import { RouteConfig } from "../../../config/routeConfig.ts";
import { Routes, Route } from "react-router";
import { Suspense, useMemo } from "react";
import { ErrorBoundary } from "@/shared/ui/ErrorBoundary/ErrorBoundary.tsx";

interface RouterAppProviderProps {
  routes: RouteConfig[];
}

export const RouterAppProvider = (props: RouterAppProviderProps) => {
  const { routes } = props;

  const renderRoutes = useMemo(() => {
    return routes.map((route, index) => {
      const { element: Element, path, guards = [], skeleton: Skeleton } = route;

      let wrappedElement = <Element />;
      if (guards.length > 0) {
        wrappedElement = guards.reduce(
          (child, Guard) => <Guard>{child}</Guard>,
          wrappedElement
        );
      }
      
      wrappedElement = (
        <ErrorBoundary>
          <Suspense fallback={<Skeleton/>}>{wrappedElement}</Suspense>
        </ErrorBoundary>
      );

      return (
        <Route key={index} path={path} element={wrappedElement} />
      );
    });
  }, [routes]);

  return <Routes>{renderRoutes}</Routes>;
};