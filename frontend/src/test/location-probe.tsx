import { useLocation } from 'react-router'

// The current path and query, so tests can check what a page wrote to the URL.
export function LocationProbe() {
  const location = useLocation()
  return (
    <output data-testid="location" hidden>
      {`${location.pathname}${location.search}`}
    </output>
  )
}
