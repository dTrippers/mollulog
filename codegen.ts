import { CodegenConfig } from "@graphql-codegen/cli";
import { baqlAuthorizationHeaders } from "./app/lib/baql/api-key";

const baqlUrl = process.env.VITE_BAQL_URL ?? "https://api.baql.net/graphql";
const baqlHeaders = baqlAuthorizationHeaders(process.env.BAQL_API_KEY);

const config: CodegenConfig = {
  // Introspection needs a key with the `introspection` permission once BAQL requires keys.
  schema: Object.keys(baqlHeaders).length > 0 ? { [baqlUrl]: { headers: baqlHeaders } } : baqlUrl,
  documents: ["app/**/*.{ts,tsx}"],
  config: {
    scalars: {
      ISO8601Date: "string",
      ISO8601DateTime: "Date",
    },
  },
  ignoreNoDocuments: true,
  generates: {
    "./app/graphql/": {
      preset: "client",
      config: {
        useTypeImports: true,
        avoidOptionals: true,
        enumType: "native",
      },
    },
  },
};

export default config;
