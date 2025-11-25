import { getProcesses, deleteProcess } from './helpers.js';

class ProcessSearch {
    constructor() {
        this.search_input = document.getElementById('search-input');
        this.status_filter = document.getElementById('status-filter');
        this.delete_input = document.getElementById('delete-input');
        this.result_list = document.getElementById('result-list');
        this.init_events();
    }

    init_events() {
        document.getElementById('search-button').addEventListener('click', () => this.search());
        document.getElementById('delete-button').addEventListener('click', () => this.deleteProcess());
    }

    search() {
        const query = this.search_input.value.toLowerCase();
        const status = this.status_filter.value;
        let results = getProcesses();
        if (status !== 'all') {
            results = results.filter(p => p.status === status);
        }
        if (query) {
            results = results.filter(p => p.name.toLowerCase().includes(query) || p.pid.toString() === query);
        }
        this.result_list.innerHTML = '';
        results.forEach(p => {
            const li = document.createElement('li');
            li.textContent = `Name: ${p.name} | PID: ${p.pid} | Status: ${p.status} | Memory: ${p.memorySize}Kb | Burst: ${p.burstTime} | Priority: ${p.priority} | Arrival: ${p.arrivalTime}`;
            this.result_list.appendChild(li);
        });
        if (results.length === 0) {
            const li = document.createElement('li');
            li.textContent = 'No processes found.';
            this.result_list.appendChild(li);
        }
    }

    deleteProcess() {
        const query = this.delete_input.value.toLowerCase();
        if (!query) {
            alert('Please enter a process name or PID to delete.');
            return;
        }
        let processes = getProcesses();
        const process = processes.find(p => p.name.toLowerCase() === query || p.pid.toString() === query);
        if (process) {
            deleteProcess(process.pid);
            alert(`Process ${process.name} (PID ${process.pid}) deleted.`);
            this.delete_input.value = '';
            this.search(); // Refresh results
        } else {
            alert('Process not found.');
        }
    }
}

const search = new ProcessSearch();