import { expect, it, vi } from "vitest";
import { ImageStack } from "./components/content";
import { RenderNodes, NodeBoundary } from "./node-renderer";

vi.mock("react-native", () => ({ View: "View", StyleSheet: { create: x => x } }));
vi.mock("@getpaseo/plugin/client", () => ({}));
vi.mock("@getpaseo/plugin/client/react-native", () => ({}));
vi.mock("@getpaseo/plugin/client/ui", () => ({}));

it("isolates each compact preview, including repeated sources with different captions", () => {
  const images = [{ src: "a.png", alt: "Before" }, { src: "a.png", alt: "After" }];
  const group = ImageStack({ images }).props.children;
  const previews = RenderNodes(group.props).props.children;
  expect(previews.map(item => item.type)).toEqual([NodeBoundary, NodeBoundary]);
  expect(previews.map(item => item.props.node.props)).toEqual(images);
  expect(previews[0].key).not.toBe(previews[1].key);
});
