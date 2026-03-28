import { createGlobalStyle } from "styled-components";

export const GlobalStyle = createGlobalStyle`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    min-height: 100vh;
  }

  #root {
    max-width: 1024px;
    margin: 0 auto;
    padding: ${({ theme }) => theme.space[14]};
    font-family: ${({ theme }) => theme.fontFamily.sans};
    line-height: ${({ theme }) => theme.lineHeight.normal};
    font-weight: ${({ theme }) => theme.fontWeight.normal};
    color: ${({ theme }) => theme.color.text};
    background-color: ${({ theme }) => theme.color.bgPage};
  }
`;
