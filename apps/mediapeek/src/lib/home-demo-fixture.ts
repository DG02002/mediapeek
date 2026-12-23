import outputs from "./home-demo-outputs.json"

export const homeDemoFixture = {
  sourceUrl: "https://cdn.example.com/public/media/MediaPeek-Demo-Pack.zip#Demo-Showcase-Clip.mkv",
  results: {
    json: JSON.stringify(outputs.json),
    text: outputs.text,
    normalJson: JSON.stringify(outputs.normalJson),
    normalText: outputs.normalText,
  },
}
