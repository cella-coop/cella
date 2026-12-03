// Whether the browser has hydrated the page it was served: before, a
// lazy component is awaited where it stands, as the server rendered it;
// after, it is fetched beside the page (`Lazy`). The app's root layout
// puts it in context and says so as it mounts.
export class HydrationState {
  hydrated = false

  done() {
    this.hydrated = true
  }
}
