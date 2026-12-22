import { Outlet } from "react-router";
import { hideAlways, type PageShareHandle } from "~/lib/page-share";

// Account settings of the signed-in person; every screen under it needs sign-in.
export const handle = { pageShare: hideAlways } satisfies PageShareHandle;

export default function EditTemplate() {
  return (
    <div className="max-w-3xl">
      <Outlet />
    </div>
  );
}
