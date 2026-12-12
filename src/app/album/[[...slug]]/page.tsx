import { redirect } from "next/navigation";

// The photo album was retired; old links land on the home page.
export default function AlbumRetired() {
  redirect("/");
}
