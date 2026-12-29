import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Photo } from "../hooks/use-photos";
import { PhotoPicker } from "./photo-picker";

const photo = (id: string): Photo => ({ id, blob: new Blob(), previewUrl: `blob:${id}` });

const setup = (photos: Photo[], overrides: { isFull?: boolean; error?: string } = {}) => {
  const onAdd = vi.fn();
  const onRemove = vi.fn();
  render(
    <PhotoPicker
      photos={photos}
      error={overrides.error ?? null}
      isFull={overrides.isFull ?? false}
      disabled={false}
      onAdd={onAdd}
      onRemove={onRemove}
    />,
  );
  return { onAdd, onRemove };
};

describe("PhotoPicker", () => {
  it("offers the rear camera and the gallery", () => {
    setup([]);
    const camera = screen.getByLabelText("Take photo");
    expect(camera.getAttribute("capture")).toBe("environment");
    expect(screen.getByLabelText("Choose").hasAttribute("multiple")).toBe(true);
  });

  it("passes picked files up", async () => {
    const { onAdd } = setup([]);
    const file = new File(["x"], "leaf.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText("Choose"), file);
    expect((onAdd.mock.calls[0]![0] as FileList)[0]).toBe(file);
  });

  it("accepts dropped photos, but not once it is full", () => {
    const files = [new File(["x"], "leaf.jpg", { type: "image/jpeg" })];
    const empty = setup([]);
    fireEvent.drop(screen.getByRole("region", { name: "Your photos" }), {
      dataTransfer: { files },
    });
    expect(empty.onAdd).toHaveBeenCalledWith(files);
    cleanup();

    const full = setup([photo("a"), photo("b"), photo("c")], { isFull: true });
    fireEvent.drop(screen.getByRole("region", { name: "Your photos" }), {
      dataTransfer: { files },
    });
    expect(full.onAdd).not.toHaveBeenCalled();
  });

  it("removes the photo whose button was pressed", async () => {
    const { onRemove } = setup([photo("a"), photo("b")]);
    await userEvent.click(screen.getByRole("button", { name: "Remove photo 2" }));
    expect(onRemove).toHaveBeenCalledWith("b");
  });

  it("disables both inputs once three photos are added", () => {
    setup([photo("a"), photo("b"), photo("c")], { isFull: true });
    expect(screen.getByText("3 of 3")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Take photo").disabled).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Choose").disabled).toBe(true);
  });

  it("announces a photo that could not be read", () => {
    setup([], { error: "That photo couldn't be read." });
    expect(screen.getByRole("alert").textContent).toBe("That photo couldn't be read.");
  });
});
