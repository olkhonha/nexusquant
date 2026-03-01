import sys
import json
import pandas as pd
import pandas_ta as ta
import traceback

def handle_request(line):
    try:
        req = json.loads(line)
        strategy_code = req.get('code')
        input_data = req.get('input')
        
        # 1. Prepare Data
        # Input history is List[HistoricalCandle]
        history = input_data.get('historicalData', [])
        df = pd.DataFrame(history)
        
        if not df.empty:
            df.rename(columns={'time': 'datetime'}, inplace=True)
            # Ensure index is datetime if possible
            # Standard columns for pandas-ta: open, high, low, close, volume (lowercase)
            df.columns = [c.lower() for c in df.columns]
        
        # 2. Execution Context
        # Provide a standard environment for the user strategy
        # 'ta' is already imported, but let's make it available as 'ta' and also attach to df
        context = {
            'pd': pd,
            'ta': ta,
            'df': df,
            'price': input_data.get('price'),
            'ticker': input_data.get('ticker'),
            'params': input_data.get('params', {}),
            'result': None
        }
        
        # Check if the user wants to use pandas-ta helpers
        # Example in strategy: df.ta.rsi(length=14, append=True)
        
        # 3. Execute User Code
        # We wrap it in a function called 'on_data' if it's not already
        exec_globals = {}
        exec_globals.update(context)
        
        try:
            exec(strategy_code, exec_globals)
            
            # Extract result
            # User can either set 'result' Variable or define 'get_signal' function
            if 'get_signal' in exec_globals and callable(exec_globals['get_signal']):
                result = exec_globals['get_signal'](input_data.get('ticker'), input_data.get('price'), history)
            elif 'result' in exec_globals:
                result = exec_globals['result']
            else:
                result = {"action": "HOLD", "confidence": 0, "reasoning": "Strategy did not set 'result' or define 'get_signal'"}
            
            return result
        except Exception as e:
            return {"action": "HOLD", "confidence": 0, "reasoning": f"Runtime Error: {str(e)}\n{traceback.format_exc()}"}

    except Exception as e:
        return {"action": "HOLD", "confidence": 0, "reasoning": f"Bridge Error: {str(e)}"}

def main():
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        
        result = handle_request(line)
        print(json.dumps(result))
        sys.stdout.flush()

if __name__ == "__main__":
    main()
