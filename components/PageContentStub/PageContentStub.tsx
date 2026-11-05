"use client";

const PageContentStub = ({ title, msg }: { title: string; msg: string }) => {
  return (
    <>
      <h1>{title}</h1>
      <p>{msg}</p>
    </>
  );
};

export default PageContentStub;
