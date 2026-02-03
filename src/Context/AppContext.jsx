import React, {  createContext, useContext, useState, useEffect} from 'react';


const GlobalContext = createContext();

export function AppDataProvider ({ children }){
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
    useEffect(() => {
        localStorage.setItem('theme', theme);
        document.body.className = theme;
    }, [theme]);

    return (
        <GlobalContext.Provider value={{
            theme,
            setTheme,
        }}>
            {children}
        </GlobalContext.Provider>
    );
}

export function useMyContext() {
    return useContext(GlobalContext);
}